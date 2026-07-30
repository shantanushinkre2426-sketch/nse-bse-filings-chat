/**
 * Storage.
 *
 * The `_Data` sheet is the time-series store, in long format:
 *
 *     Code | Date (yyyy-MM-dd text) | Value
 *
 * Apps Script's cost is dominated by round trips to the spreadsheet, not by
 * computation, so everything here reads and writes in a single batched call.
 * Rewriting ~20,000 rows in one `setValues` takes well under a second; doing it
 * cell by cell would take minutes and blow the execution limit.
 */

/** Create any missing sheets and give them their headers. */
function ensureSheets() {
  const ss = SpreadsheetApp.getActive();

  if (!ss.getSheetByName(SHEETS.DATA)) {
    const sheet = ss.insertSheet(SHEETS.DATA);
    sheet.getRange(1, 1, 1, 3).setValues([['Code', 'Date', 'Value']]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    // Dates are stored as text so no timezone conversion can shift them.
    sheet.getRange('B:B').setNumberFormat('@');
    sheet.hideSheet();
  }

  if (!ss.getSheetByName(SHEETS.LOG)) {
    const sheet = ss.insertSheet(SHEETS.LOG);
    sheet
      .getRange(1, 1, 1, 5)
      .setValues([['Timestamp', 'Indicator', 'Status', 'Points', 'Detail']])
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.hideSheet();
  }

  if (!ss.getSheetByName(SHEETS.MANUAL)) {
    const sheet = ss.insertSheet(SHEETS.MANUAL);
    sheet
      .getRange(1, 1, 1, 3)
      .setValues([['Code', 'Date (yyyy-mm-dd)', 'Value']])
      .setFontWeight('bold')
      .setBackground('#1f2937')
      .setFontColor('#e5e7eb');
    sheet.setFrozenRows(1);
    sheet.getRange('B:B').setNumberFormat('@');

    // Seed with the series that have no free API, so the sheet explains itself.
    sheet.getRange(2, 1, 6, 3).setValues([
      ['IN.REPO.RATE', '2025-12-05', 5.25],
      ['IN.CRR', '2025-11-29', 3.0],
      ['IN.GSEC.10Y', '2026-06-30', 6.545],
      ['IN.PMI.MFG', '2026-06-30', 58.3],
      ['IN.PMI.SVC', '2026-06-30', 60.5],
      ['IN.FX.RESERVES', '2026-06-26', 712.4],
    ]);
    sheet.getRange(9, 1).setValue(
      'Add a row per observation. Codes must match the catalogue exactly. ' +
      'These are starting values — replace them with the current published prints.'
    );
    sheet.getRange(9, 1).setFontColor('#9ca3af').setFontStyle('italic');
    sheet.setColumnWidth(1, 160);
    sheet.setColumnWidth(2, 140);
  }

  if (!ss.getSheetByName(SHEETS.DASHBOARD)) {
    ss.insertSheet(SHEETS.DASHBOARD, 0);
  }
}

/**
 * Read the whole store into `{ code: [{date, value}, ...] }`.
 * One `getValues` call regardless of how many series are held.
 */
function readAllSeries() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DATA);
  const result = {};
  if (!sheet) return result;

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return result;

  const values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();

  for (let i = 0; i < values.length; i += 1) {
    const code = String(values[i][0]).trim();
    if (!code) continue;

    const date = values[i][1] instanceof Date ? isoDate(values[i][1]) : String(values[i][1]).trim();
    const value = Number(values[i][2]);
    if (!isFinite(value)) continue;

    if (!result[code]) result[code] = [];
    result[code].push({ date: date, value: value });
  }

  // Guarantee ascending order regardless of how rows were written.
  for (const code in result) {
    if (Object.prototype.hasOwnProperty.call(result, code)) {
      result[code].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    }
  }
  return result;
}

/**
 * Replace the entire store.
 *
 * A full rewrite rather than an incremental merge: at this data volume it is
 * both faster and safer than trying to patch rows in place, and it guarantees
 * the sheet never accumulates duplicates.
 */
function writeAllSeries(seriesByCode) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.DATA);
  if (!sheet) throw new Error('_Data sheet is missing — run Terminal ▸ Set up.');

  const rows = [];
  const codes = Object.keys(seriesByCode).sort();

  for (let c = 0; c < codes.length; c += 1) {
    const code = codes[c];
    const points = seriesByCode[code];
    for (let i = 0; i < points.length; i += 1) {
      rows.push([code, points[i].date, points[i].value]);
    }
  }

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, 3).clearContent();

  if (rows.length) {
    sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  }
  return rows.length;
}

/**
 * Merge freshly fetched points into the stored series.
 * Later observations for the same date supersede earlier ones.
 */
function mergeSeries(existing, incoming) {
  const byDate = {};
  for (let i = 0; i < existing.length; i += 1) byDate[existing[i].date] = existing[i].value;
  for (let i = 0; i < incoming.length; i += 1) byDate[incoming[i].date] = incoming[i].value;

  const dates = Object.keys(byDate).sort();
  const merged = [];
  for (let i = 0; i < dates.length; i += 1) {
    merged.push({ date: dates[i], value: byDate[dates[i]] });
  }

  return merged.length > HISTORY_LIMIT ? merged.slice(merged.length - HISTORY_LIMIT) : merged;
}

/** Append run outcomes to `_Log`, keeping the most recent 500 lines. */
function writeLog(entries) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.LOG);
  if (!sheet || !entries.length) return;

  const stamp = new Date();
  const rows = entries.map(function (entry) {
    return [stamp, entry.code, entry.status, entry.points, entry.detail || ''];
  });

  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 5).setValues(rows);

  const lastRow = sheet.getLastRow();
  if (lastRow > 501) sheet.deleteRows(2, lastRow - 501);
}
