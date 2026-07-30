/**
 * Entry points: the menu, the refresh pipeline, triggers and custom functions.
 *
 * Execution-limit note. Apps Script kills a run at six minutes. A full refresh
 * of this catalogue takes roughly 30–60 seconds, but the pipeline is written to
 * be interruption-safe anyway: it merges into the store per indicator, so a run
 * that is cut short leaves the sheet consistent and the next run picks up the
 * rest.
 */

/** Custom menu. Runs automatically when the spreadsheet opens. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('📊 Terminal')
    .addItem('Refresh now', 'refreshAll')
    .addItem('Rebuild dashboard (no fetch)', 'buildDashboard')
    .addSeparator()
    .addItem('Set up / repair sheets', 'setup')
    .addItem('Set FRED API key…', 'promptForFredKey')
    .addSeparator()
    .addItem('Enable hourly auto-refresh', 'installTrigger')
    .addItem('Disable auto-refresh', 'removeTriggers')
    .addSeparator()
    .addItem('Show pipeline log', 'showLog')
    .addItem('About', 'showAbout')
    .addToUi();
}

/** First-run setup: create the sheets, pull data, draw the board. */
function setup() {
  ensureSheets();
  const ui = SpreadsheetApp.getUi();

  const response = ui.alert(
    'India Macro Terminal',
    'Sheets created.\n\nFetch data now? This takes about a minute.\n\n' +
      'Keyless sources (Stooq, World Bank) work immediately. ' +
      'Set a free FRED key afterwards to unlock the global monitor and India CPI/IIP.',
    ui.ButtonSet.YES_NO
  );

  if (response === ui.Button.YES) {
    refreshAll();
  } else {
    buildDashboard();
  }
}

/**
 * Fetch every indicator, merge into the store, rebuild the board.
 *
 * A lock prevents a manual refresh and a trigger from running concurrently and
 * writing over each other — the store is rewritten wholesale, so overlapping
 * runs would otherwise lose data.
 */
function refreshAll() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    SpreadsheetApp.getActive().toast('A refresh is already running.', 'Terminal', 5);
    return;
  }

  try {
    ensureSheets();

    const store = readAllSeries();
    const fredKey = getProp(PROP.FRED_KEY);
    const log = [];
    let succeeded = 0;
    let failed = 0;

    for (let i = 0; i < CATALOGUE.length; i += 1) {
      const indicator = CATALOGUE[i];

      // Skip FRED entirely rather than failing each series in turn when no key
      // is configured — it keeps the log readable.
      if (indicator.source === 'fred' && !fredKey) {
        log.push({ code: indicator.code, status: 'SKIPPED', points: 0, detail: 'no FRED key' });
        continue;
      }

      try {
        const fetched = fetchIndicator(indicator, fredKey);

        if (!fetched.length) {
          log.push({ code: indicator.code, status: 'EMPTY', points: 0, detail: 'source returned no rows' });
          failed += 1;
          continue;
        }

        store[indicator.code] = mergeSeries(store[indicator.code] || [], fetched);
        log.push({ code: indicator.code, status: 'OK', points: fetched.length, detail: indicator.source });
        succeeded += 1;
      } catch (error) {
        log.push({
          code: indicator.code,
          status: 'FAILED',
          points: 0,
          detail: String(error && error.message ? error.message : error).slice(0, 250),
        });
        failed += 1;
      }

      // Be polite to the upstream hosts.
      Utilities.sleep(MIN_REQUEST_GAP_MS);
    }

    const rowsWritten = writeAllSeries(store);
    writeLog(log);
    setProp(PROP.LAST_REFRESH, Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy HH:mm') + ' IST');

    buildDashboard();

    SpreadsheetApp.getActive().toast(
      succeeded + ' series updated, ' + failed + ' failed, ' + rowsWritten + ' observations stored.',
      'Terminal',
      8
    );
  } finally {
    lock.releaseLock();
  }
}

/** Refresh only the fast-moving market series. Cheap enough to run every 15 minutes. */
function refreshMarkets() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;

  try {
    const store = readAllSeries();
    const log = [];

    for (let i = 0; i < CATALOGUE.length; i += 1) {
      const indicator = CATALOGUE[i];
      if (indicator.source !== 'stooq') continue;

      try {
        const fetched = fetchIndicator(indicator, '');
        if (fetched.length) {
          store[indicator.code] = mergeSeries(store[indicator.code] || [], fetched);
          log.push({ code: indicator.code, status: 'OK', points: fetched.length, detail: 'stooq' });
        }
      } catch (error) {
        log.push({ code: indicator.code, status: 'FAILED', points: 0, detail: String(error).slice(0, 200) });
      }
      Utilities.sleep(MIN_REQUEST_GAP_MS);
    }

    writeAllSeries(store);
    writeLog(log);
    setProp(PROP.LAST_REFRESH, Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy HH:mm') + ' IST');
    buildDashboard();
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Triggers
// ---------------------------------------------------------------------------

/**
 * Install the auto-refresh schedule: markets hourly, everything daily at 07:00
 * IST — before the Indian market opens and after the overnight US close.
 */
function installTrigger() {
  removeTriggers();

  ScriptApp.newTrigger('refreshMarkets').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('refreshAll').timeBased().atHour(7).everyDays(1).inTimezone('Asia/Kolkata').create();

  SpreadsheetApp.getUi().alert(
    'Auto-refresh enabled',
    'Market series refresh hourly.\nThe full catalogue refreshes daily at 07:00 IST.',
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function removeTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i += 1) {
    ScriptApp.deleteTrigger(triggers[i]);
  }
}

// ---------------------------------------------------------------------------
// Settings and help
// ---------------------------------------------------------------------------

function promptForFredKey() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    'FRED API key',
    'Free from fredaccount.stlouisfed.org/apikeys — takes about a minute.\n\n' +
      'Unlocks the global monitor (Fed, ECB, US CPI, Treasuries) and India CPI/IIP.\n\n' +
      'Paste the key:',
    ui.ButtonSet.OK_CANCEL
  );

  if (response.getSelectedButton() !== ui.Button.OK) return;

  const key = response.getResponseText().trim();
  if (!key) return;

  setProp(PROP.FRED_KEY, key);
  ui.alert('Saved', 'Key stored in script properties. Run Terminal ▸ Refresh now.', ui.ButtonSet.OK);
}

function showLog() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.LOG);
  if (!sheet) return;
  sheet.showSheet();
  sheet.activate();
}

function showAbout() {
  SpreadsheetApp.getUi().alert(
    'India Macro Terminal — Sheets edition',
    CATALOGUE.length + ' indicators.\n\n' +
      'Sources: Stooq and World Bank (no key), FRED (free key), and the Manual sheet ' +
      'for series with no free API — repo rate, PMI, G-Sec yield, FX reserves.\n\n' +
      'This is the data and analytics layer of the full terminal. The complete ' +
      'application — 198 indicators, 16 modules, alerts, AI briefs — runs as a ' +
      'Next.js app; see the repository README.',
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

// ---------------------------------------------------------------------------
// Custom spreadsheet functions
// ---------------------------------------------------------------------------

/**
 * Latest value for an indicator, for use anywhere in the workbook.
 *
 *   =IMT("IN.NIFTY50")
 *   =IMT("IN.CPI.YOY", "change")
 *
 * Fields: value (default), change, changepct, date, high52, low52, percentile,
 * zscore, status.
 *
 * @param {string} code Indicator code from the catalogue.
 * @param {string} field Which statistic to return.
 * @return The requested statistic.
 * @customfunction
 */
function IMT(code, field) {
  if (!code) return '#NO CODE';

  const indicator = getIndicator(String(code).trim());
  if (!indicator) return '#UNKNOWN CODE';

  const store = readAllSeries();
  const points = store[indicator.code] || [];
  if (!points.length) return '#NO DATA';

  const stats = summarise(points, indicator);
  const which = String(field || 'value').toLowerCase();

  switch (which) {
    case 'value': return stats.latest;
    case 'change': return stats.change;
    case 'changepct': return stats.changePercent;
    case 'date': return stats.latestDate;
    case 'high52': return stats.high52;
    case 'low52': return stats.low52;
    case 'percentile': return stats.percentile;
    case 'zscore': return stats.zScore;
    case 'status': return evaluateStatus(stats, indicator).status;
    default: return '#BAD FIELD';
  }
}

/**
 * The full history of an indicator as a two-column range, for charting.
 *
 *   =IMT_HISTORY("IN.USDINR", 250)
 *
 * @param {string} code Indicator code.
 * @param {number} limit Most recent N observations (default 120).
 * @return {Array<Array<string|number>>} Date and value columns.
 * @customfunction
 */
function IMT_HISTORY(code, limit) {
  if (!code) return [['#NO CODE', '']];

  const indicator = getIndicator(String(code).trim());
  if (!indicator) return [['#UNKNOWN CODE', '']];

  const store = readAllSeries();
  const points = store[indicator.code] || [];
  if (!points.length) return [['#NO DATA', '']];

  const take = Math.max(1, Math.min(limit || 120, points.length));
  const tail = points.slice(points.length - take);

  const out = [['Date', indicator.name]];
  for (let i = 0; i < tail.length; i += 1) {
    out.push([tail[i].date, tail[i].value]);
  }
  return out;
}
