/**
 * Data sources.
 *
 * Every connector returns the same shape — an array of `{date, value}` with
 * `date` as `yyyy-MM-dd` — so the pipeline treats them identically. A failure
 * in one source is recorded as a warning and never stops the run.
 *
 * Apps Script quota note: `UrlFetchApp` allows 20,000 calls a day on Workspace
 * accounts and 100,000 on consumer ones, so a catalogue of this size refreshing
 * hourly uses well under 1% of the budget.
 */

/** Requests are spaced by this many milliseconds per host to stay polite. */
const MIN_REQUEST_GAP_MS = 300;

/**
 * HTTP GET with exponential backoff.
 *
 * `muteHttpExceptions` is on so a 4xx is inspected rather than thrown, letting
 * the caller distinguish "this symbol does not exist" from "the host is down".
 */
function httpGet(url, attempts) {
  const maxAttempts = attempts || 3;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        followRedirects: true,
        validateHttpsCertificates: true,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; IndiaMacroTerminal/1.0 Sheets)',
          Accept: 'text/csv, application/json, text/plain, */*',
        },
      });

      const status = response.getResponseCode();
      if (status >= 200 && status < 300) return response.getContentText();

      // 4xx other than 429 will not improve with another attempt.
      if (status < 500 && status !== 429) {
        throw new Error('HTTP ' + status + ' from ' + hostOf(url));
      }
      lastError = new Error('HTTP ' + status + ' from ' + hostOf(url));
    } catch (error) {
      lastError = error;
    }

    if (attempt < maxAttempts) {
      // Full jitter, capped — Apps Script bills wall-clock time against the
      // 6-minute execution limit, so backoff stays short.
      Utilities.sleep(Math.floor(Math.random() * Math.min(500 * Math.pow(2, attempt - 1), 4000)));
    }
  }

  throw lastError || new Error('request failed: ' + url);
}

function hostOf(url) {
  const match = /^https?:\/\/([^/]+)/.exec(url);
  return match ? match[1] : url;
}

/** Minimal CSV split that copes with quoted fields. */
function parseCsv(text) {
  return Utilities.parseCsv(text);
}

/** Format a Date as `yyyy-MM-dd` in UTC, independent of the sheet's timezone. */
function isoDate(date) {
  return Utilities.formatDate(date, 'UTC', 'yyyy-MM-dd');
}

/** Discard non-finite values, de-duplicate on date (last wins), sort ascending. */
function normalisePoints(points) {
  const byDate = {};
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const value = Number(point.value);
    if (!isFinite(value)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(point.date)) continue;
    byDate[point.date] = value;
  }

  const dates = Object.keys(byDate).sort();
  const out = [];
  for (let i = 0; i < dates.length; i += 1) {
    out.push({ date: dates[i], value: byDate[dates[i]] });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stooq — keyless end-of-day quotes
// ---------------------------------------------------------------------------

/**
 * Stooq publishes a plain CSV per symbol: Date,Open,High,Low,Close,Volume.
 * No key, no rate limit worth worrying about, and it covers Indian indices,
 * the rupee crosses and the commodity complex.
 */
function fetchStooq(symbol) {
  const url = 'https://stooq.com/q/d/l/?s=' + encodeURIComponent(symbol) + '&i=d';
  const rows = parseCsv(httpGet(url));

  if (rows.length < 2) throw new Error('Stooq returned no rows for ' + symbol);

  const header = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const dateIdx = header.indexOf('date');
  const closeIdx = header.indexOf('close');
  if (dateIdx === -1 || closeIdx === -1) {
    throw new Error('Unexpected Stooq layout for ' + symbol + ': ' + header.join(','));
  }

  const points = [];
  for (let i = 1; i < rows.length; i += 1) {
    points.push({ date: String(rows[i][dateIdx]).slice(0, 10), value: rows[i][closeIdx] });
  }
  return normalisePoints(points);
}

// ---------------------------------------------------------------------------
// World Bank — keyless annual series
// ---------------------------------------------------------------------------

/**
 * The authoritative long-run history for India's national accounts and
 * external position. Lags the NSO by six to nine months, which is why it is
 * used for the annual series and never for anything high-frequency.
 */
function fetchWorldBank(indicatorId, scale) {
  const url =
    'https://api.worldbank.org/v2/country/IND/indicator/' +
    encodeURIComponent(indicatorId) +
    '?format=json&per_page=200';

  const payload = JSON.parse(httpGet(url));
  if (!payload || payload.length < 2 || !payload[1]) {
    throw new Error('World Bank returned no observations for ' + indicatorId);
  }

  const factor = scale || 1;
  const rows = payload[1];
  const points = [];

  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].value === null) continue;
    // World Bank annual observations are keyed by calendar year.
    points.push({ date: rows[i].date + '-12-31', value: Number(rows[i].value) * factor });
  }
  return normalisePoints(points);
}

// ---------------------------------------------------------------------------
// FRED — free API key
// ---------------------------------------------------------------------------

/**
 * FRED covers the global backdrop and mirrors a few Indian series from the
 * OECD and IMF. Without a key the connector reports itself unavailable and
 * those rows fall back to whatever is already stored.
 */
function fetchFred(seriesId, apiKey, scale) {
  if (!apiKey) throw new Error('FRED_API_KEY is not set (Terminal ▸ Settings)');

  const url =
    'https://api.stlouisfed.org/fred/series/observations' +
    '?series_id=' + encodeURIComponent(seriesId) +
    '&api_key=' + encodeURIComponent(apiKey) +
    '&file_type=json' +
    '&observation_start=2015-01-01';

  const payload = JSON.parse(httpGet(url));
  if (!payload || !payload.observations) {
    throw new Error('FRED returned no observations for ' + seriesId);
  }

  const factor = scale || 1;
  const points = [];
  for (let i = 0; i < payload.observations.length; i += 1) {
    const observation = payload.observations[i];
    // FRED encodes a missing observation as ".".
    if (observation.value === '.' || observation.value === '') continue;
    points.push({ date: observation.date, value: Number(observation.value) * factor });
  }
  return normalisePoints(points);
}

// ---------------------------------------------------------------------------
// Manual sheet
// ---------------------------------------------------------------------------

/**
 * Series with no free API. The `Manual` sheet is a plain three-column table —
 * Code, Date, Value — and is treated as just another source, so manually
 * maintained numbers get the same statistics, traffic lights and sparklines as
 * fetched ones.
 */
function fetchManual(code) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEETS.MANUAL);
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  const points = [];

  for (let i = 0; i < values.length; i += 1) {
    const row = values[i];
    if (String(row[0]).trim() !== code) continue;

    const date = row[1] instanceof Date ? isoDate(row[1]) : String(row[1]).trim().slice(0, 10);
    points.push({ date: date, value: row[2] });
  }
  return normalisePoints(points);
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------

/**
 * Fetch one catalogue entry, applying any post-fetch transform.
 * Throws on failure; the caller records the warning.
 */
function fetchIndicator(indicator, fredKey) {
  let points;

  switch (indicator.source) {
    case 'stooq':
      points = fetchStooq(indicator.ref);
      break;
    case 'worldbank':
      points = fetchWorldBank(indicator.ref, indicator.scale);
      break;
    case 'fred':
      points = fetchFred(indicator.ref, fredKey, indicator.scale);
      break;
    case 'manual':
      points = fetchManual(indicator.code);
      break;
    default:
      throw new Error('Unknown source: ' + indicator.source);
  }

  if (indicator.transform === 'yoy') {
    points = toYearOnYear(points, indicator.freq);
  }

  // Trim to the retention window, keeping the most recent observations.
  if (points.length > HISTORY_LIMIT) {
    points = points.slice(points.length - HISTORY_LIMIT);
  }
  return points;
}
