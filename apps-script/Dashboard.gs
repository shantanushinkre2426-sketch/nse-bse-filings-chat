/**
 * The dashboard sheet.
 *
 * Renders the terminal's executive board in Sheets: one row per indicator with
 * the level, the change, the period, a 52-week position, a percentile, a native
 * `SPARKLINE` and a traffic light — grouped exactly as the web app groups them.
 *
 * The whole sheet is composed in memory and written with a handful of range
 * calls. Formatting is applied as batched arrays rather than per cell, which is
 * the difference between a two-second refresh and a two-minute one.
 */

/** Terminal palette, matched to the web app's dark theme. */
const THEME = {
  bg: '#0a0d13',
  panel: '#12161f',
  border: '#1e2530',
  text: '#e6eaf0',
  muted: '#8a94a6',
  accent: '#e8a33d',
  pos: '#35d07f',
  neg: '#f0555a',
  flat: '#7a8699',
  green: '#2fa36b',
  amber: '#d99320',
  red: '#d94048',
  grey: '#4b5563',
};

const STATUS_COLOUR = {
  green: THEME.green,
  amber: THEME.amber,
  red: THEME.red,
  grey: THEME.grey,
};

const COLUMNS = ['', 'Indicator', 'Latest', 'Change', 'Period', '52w Low', '52w High', '% of Range', 'Pctile', 'Trend', 'Source'];

/** Hidden columns holding the sparkline series, starting here. */
const SPARK_START_COL = 13;

/**
 * Rebuild the dashboard from whatever is in the store.
 * Safe to call without refreshing — it never touches the network.
 */
function buildDashboard() {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEETS.DASHBOARD) || ss.insertSheet(SHEETS.DASHBOARD, 0);
  const store = readAllSeries();

  sheet.clear();
  sheet.clearFormats();

  const rows = [];
  const formats = [];   // per-row style descriptors applied after the bulk write
  const sparkData = []; // hidden numeric series backing SPARKLINE

  // --- Title ---------------------------------------------------------------
  rows.push(['INDIA MACRO TERMINAL', '', '', '', '', '', '', '', '', '', '']);
  formats.push({ type: 'title' });
  sparkData.push([]);

  const lastRefresh = getProp(PROP.LAST_REFRESH);
  rows.push([
    lastRefresh ? 'Last refreshed ' + lastRefresh : 'Not yet refreshed — Terminal ▸ Refresh now',
    '', '', '', '', '', '', '', '', '', '',
  ]);
  formats.push({ type: 'subtitle' });
  sparkData.push([]);

  rows.push(['', '', '', '', '', '', '', '', '', '', '']);
  formats.push({ type: 'spacer' });
  sparkData.push([]);

  // --- Groups --------------------------------------------------------------
  const byGroup = groupCatalogue();

  for (let g = 0; g < GROUP_ORDER.length; g += 1) {
    const group = GROUP_ORDER[g];
    const indicators = byGroup[group];
    if (!indicators || !indicators.length) continue;

    rows.push([group.toUpperCase(), '', '', '', '', '', '', '', '', '', '']);
    formats.push({ type: 'group' });
    sparkData.push([]);

    rows.push(COLUMNS.slice());
    formats.push({ type: 'header' });
    sparkData.push([]);

    for (let i = 0; i < indicators.length; i += 1) {
      const indicator = indicators[i];
      const points = store[indicator.code] || [];
      const stats = summarise(points, indicator);
      const evaluation = evaluateStatus(stats, indicator);

      rows.push(buildRow(indicator, stats));
      formats.push({
        type: 'data',
        status: evaluation.status,
        reason: evaluation.reason,
        favourable: isFavourableMove(stats.change, indicator.polarity),
        hasData: stats.latest !== null,
      });

      const tail = points.slice(Math.max(0, points.length - SPARK_POINTS));
      sparkData.push(tail.map(function (p) { return p.value; }));
    }

    rows.push(['', '', '', '', '', '', '', '', '', '', '']);
    formats.push({ type: 'spacer' });
    sparkData.push([]);
  }

  // --- Write ---------------------------------------------------------------
  sheet.getRange(1, 1, rows.length, COLUMNS.length).setValues(rows);
  writeSparkSeries(sheet, sparkData);
  applyFormatting(sheet, formats, rows.length);
  layoutColumns(sheet);

  sheet.setFrozenRows(0);
  SpreadsheetApp.flush();
  return rows.length;
}

/** Catalogue entries bucketed by group, preserving catalogue order. */
function groupCatalogue() {
  const byGroup = {};
  for (let i = 0; i < CATALOGUE.length; i += 1) {
    const indicator = CATALOGUE[i];
    if (!byGroup[indicator.group]) byGroup[indicator.group] = [];
    byGroup[indicator.group].push(indicator);
  }
  return byGroup;
}

/** One data row. Numbers stay numeric so Sheets can format and chart them. */
function buildRow(indicator, stats) {
  if (stats.latest === null) {
    return ['', indicator.name, 'no data', '', '', '', '', '', '', '', sourceLabel(indicator)];
  }

  // A percentage change of a rate is arithmetically valid and analytically
  // useless — a move from 0.25% to 3.60% inflation is not a 1,340% increase.
  const changeText = isRateUnit(indicator.unit)
    ? signed(stats.change, indicator.decimals) + ' pp'
    : signed(stats.change, indicator.decimals) +
      (stats.changePercent === null ? '' : '  (' + signed(stats.changePercent, 2) + '%)');

  return [
    '', // traffic light, coloured in applyFormatting
    indicator.name,
    round(stats.latest, indicator.decimals),
    changeText,
    stats.latestDate,
    round(stats.low52, indicator.decimals),
    round(stats.high52, indicator.decimals),
    stats.rangePosition === null ? '' : Math.round(stats.rangePosition) / 100,
    stats.percentile === null ? '' : Math.round(stats.percentile) / 100,
    '', // SPARKLINE formula, set separately
    sourceLabel(indicator),
  ];
}

function sourceLabel(indicator) {
  const labels = { stooq: 'Stooq', worldbank: 'World Bank', fred: 'FRED', manual: 'Manual' };
  return labels[indicator.source] || indicator.source;
}

function round(value, decimals) {
  if (value === null || value === undefined || !isFinite(value)) return '';
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function signed(value, decimals) {
  if (value === null || value === undefined || !isFinite(value)) return '—';
  return (value > 0 ? '+' : '') + value.toFixed(decimals);
}

/**
 * Park each row's history in hidden columns and point a SPARKLINE at it.
 * Native sparklines redraw instantly and survive a copy of the sheet, which an
 * embedded chart image would not.
 */
function writeSparkSeries(sheet, sparkData) {
  let widest = 0;
  for (let i = 0; i < sparkData.length; i += 1) {
    if (sparkData[i].length > widest) widest = sparkData[i].length;
  }
  if (!widest) return;

  const grid = [];
  const formulas = [];

  for (let i = 0; i < sparkData.length; i += 1) {
    const series = sparkData[i];
    const padded = [];
    for (let c = 0; c < widest; c += 1) {
      padded.push(c < series.length ? series[c] : '');
    }
    grid.push(padded);

    if (series.length >= 2) {
      const rowNumber = i + 1;
      const from = columnLetter(SPARK_START_COL) + rowNumber;
      const to = columnLetter(SPARK_START_COL + widest - 1) + rowNumber;
      // Colour by direction over the window, which matches the web app's
      // polarity-aware sparkline for the common case.
      const rising = series[series.length - 1] >= series[0];
      formulas.push([
        '=SPARKLINE(' + from + ':' + to + ',{"charttype","line";"linewidth",1;"color","' +
        (rising ? THEME.pos : THEME.neg) + '";"empty","ignore"})',
      ]);
    } else {
      formulas.push(['']);
    }
  }

  sheet.getRange(1, SPARK_START_COL, grid.length, widest).setValues(grid);
  sheet.getRange(1, 10, formulas.length, 1).setFormulas(formulas);
  sheet.hideColumns(SPARK_START_COL, widest);
}

/** A1 column letter for a 1-based index. */
function columnLetter(index) {
  let letter = '';
  let n = index;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

/**
 * Apply the terminal styling.
 *
 * Backgrounds and font colours are built as full 2-D arrays and written in one
 * call each; only the traffic-light cells and notes need per-row treatment.
 */
function applyFormatting(sheet, formats, rowCount) {
  const width = COLUMNS.length;
  const backgrounds = [];
  const fontColours = [];
  const fontWeights = [];
  const fontSizes = [];

  for (let r = 0; r < rowCount; r += 1) {
    const spec = formats[r];
    const bgRow = [];
    const fcRow = [];
    const fwRow = [];
    const fsRow = [];

    for (let c = 0; c < width; c += 1) {
      switch (spec.type) {
        case 'title':
          bgRow.push(THEME.bg); fcRow.push(THEME.accent); fwRow.push('bold'); fsRow.push(14);
          break;
        case 'subtitle':
          bgRow.push(THEME.bg); fcRow.push(THEME.muted); fwRow.push('normal'); fsRow.push(9);
          break;
        case 'group':
          bgRow.push(THEME.bg); fcRow.push(THEME.accent); fwRow.push('bold'); fsRow.push(10);
          break;
        case 'header':
          bgRow.push(THEME.border); fcRow.push(THEME.muted); fwRow.push('bold'); fsRow.push(9);
          break;
        case 'data':
          bgRow.push(THEME.panel);
          fcRow.push(dataFontColour(c, spec));
          fwRow.push(c === 2 ? 'bold' : 'normal');
          fsRow.push(10);
          break;
        default:
          bgRow.push(THEME.bg); fcRow.push(THEME.muted); fwRow.push('normal'); fsRow.push(10);
      }
    }

    backgrounds.push(bgRow);
    fontColours.push(fcRow);
    fontWeights.push(fwRow);
    fontSizes.push(fsRow);
  }

  const range = sheet.getRange(1, 1, rowCount, width);
  range.setBackgrounds(backgrounds);
  range.setFontColors(fontColours);
  range.setFontWeights(fontWeights);
  range.setFontSizes(fontSizes);
  range.setFontFamily('Roboto Mono');
  range.setVerticalAlignment('middle');
  range.setBorder(false, false, false, false, false, false);

  // Traffic lights and their explanations.
  for (let r = 0; r < rowCount; r += 1) {
    const spec = formats[r];
    if (spec.type !== 'data' || !spec.hasData) continue;

    const cell = sheet.getRange(r + 1, 1);
    cell.setBackground(STATUS_COLOUR[spec.status] || THEME.grey);
    if (spec.reason) cell.setNote(spec.reason);
  }

  // Numeric alignment and formats.
  sheet.getRange(1, 3, rowCount, 1).setHorizontalAlignment('right');
  sheet.getRange(1, 4, rowCount, 1).setHorizontalAlignment('right');
  sheet.getRange(1, 6, rowCount, 2).setHorizontalAlignment('right');
  sheet.getRange(1, 8, rowCount, 2).setNumberFormat('0%').setHorizontalAlignment('right');
  sheet.getRange(1, 5, rowCount, 1).setHorizontalAlignment('center');

  sheet.setHiddenGridlines(true);
}

/** Font colour for one data cell — the change column carries the market colour. */
function dataFontColour(columnIndex, spec) {
  if (columnIndex === 3) {
    if (spec.favourable === null || spec.favourable === undefined) return THEME.flat;
    return spec.favourable ? THEME.pos : THEME.neg;
  }
  if (columnIndex === 1 || columnIndex === 2) return THEME.text;
  return THEME.muted;
}

/** Column widths and row heights, tuned for the information density. */
function layoutColumns(sheet) {
  sheet.setColumnWidth(1, 14);   // traffic light
  sheet.setColumnWidth(2, 230);  // indicator
  sheet.setColumnWidth(3, 95);   // latest
  sheet.setColumnWidth(4, 130);  // change
  sheet.setColumnWidth(5, 95);   // period
  sheet.setColumnWidth(6, 85);   // 52w low
  sheet.setColumnWidth(7, 85);   // 52w high
  sheet.setColumnWidth(8, 80);   // % of range
  sheet.setColumnWidth(9, 65);   // percentile
  sheet.setColumnWidth(10, 130); // sparkline
  sheet.setColumnWidth(11, 95);  // source
  sheet.setColumnWidth(12, 20);  // gutter before the hidden series
}
