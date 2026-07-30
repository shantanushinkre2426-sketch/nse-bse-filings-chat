/**
 * India Macro Terminal — Google Sheets edition.
 *
 * Configuration and the indicator catalogue.
 *
 * This is a port of the terminal's data and analytics layers to Apps Script.
 * Only sources reachable without a paid subscription are wired up:
 *
 *   stooq      keyless, end-of-day  — indices, FX, commodities
 *   worldbank  keyless, annual      — India national accounts and external position
 *   fred       free key, daily/monthly — global policy rates, US prints, some India series
 *   manual     the `Manual` sheet   — anything with no free API (repo rate, PMI, official CPI YoY)
 *
 * Everything runs in the spreadsheet's own timezone (Asia/Kolkata, set in
 * appsscript.json) and dates are stored as plain `yyyy-MM-dd` text so a
 * timezone change never shifts an observation by a day.
 */

/** Sheet names. Anything prefixed `_` is machinery and gets hidden. */
const SHEETS = {
  DASHBOARD: 'Dashboard',
  MANUAL: 'Manual',
  DATA: '_Data',
  LOG: '_Log',
};

/** Script-property keys. Set these via the Terminal menu, never in code. */
const PROP = {
  FRED_KEY: 'FRED_API_KEY',
  LAST_REFRESH: 'LAST_REFRESH',
};

/**
 * Polarity — which direction is economically favourable.
 * Drives the traffic light and the change colouring, exactly as in the web app.
 */
const POLARITY = {
  HIGHER_IS_BETTER: 'higher',
  LOWER_IS_BETTER: 'lower',
  NEUTRAL: 'neutral',
};

/**
 * The indicator catalogue.
 *
 * `green`/`amber` encode the desk convention for comfortable / watch / stressed
 * and are interpreted against `polarity`. Leave them null to fall back to a
 * distributional score against the series' own history.
 *
 * `source` and `ref` say where the series comes from:
 *   stooq     → ref is the Stooq symbol
 *   worldbank → ref is the World Bank indicator id
 *   fred      → ref is the FRED series id
 *   manual    → ref is unused; values come from the Manual sheet
 *
 * `transform: 'yoy'` computes year-on-year change from an index level after
 * fetching — that is how India CPI and IIP are derived from the FRED indices.
 */
const CATALOGUE = [
  // --- Markets --------------------------------------------------------------
  { code: 'IN.NIFTY50',    group: 'Markets',   name: 'NSE Nifty 50',            unit: 'pts', decimals: 2, freq: 'DAILY',   polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'stooq',     ref: '^nsei' },
  { code: 'IN.SENSEX',     group: 'Markets',   name: 'BSE Sensex',              unit: 'pts', decimals: 2, freq: 'DAILY',   polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'stooq',     ref: '^snx' },
  { code: 'US.SP500',      group: 'Markets',   name: 'S&P 500',                 unit: 'pts', decimals: 2, freq: 'DAILY',   polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'stooq',     ref: '^spx' },
  { code: 'CN.SHANGHAI',   group: 'Markets',   name: 'Shanghai Composite',      unit: 'pts', decimals: 2, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'stooq',     ref: '^shc' },

  // --- Currency -------------------------------------------------------------
  { code: 'IN.USDINR',     group: 'Currency',  name: 'USD/INR',                 unit: '₹',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: null, amber: null, source: 'stooq',     ref: 'usdinr' },
  { code: 'IN.EURINR',     group: 'Currency',  name: 'EUR/INR',                 unit: '₹',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: null, amber: null, source: 'stooq',     ref: 'eurinr' },
  { code: 'IN.GBPINR',     group: 'Currency',  name: 'GBP/INR',                 unit: '₹',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: null, amber: null, source: 'stooq',     ref: 'gbpinr' },
  { code: 'GLOBAL.DXY',    group: 'Currency',  name: 'US Dollar Index',         unit: '',    decimals: 2, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: null, amber: null, source: 'stooq',     ref: 'dx.f' },

  // --- Commodities ----------------------------------------------------------
  { code: 'GLOBAL.OIL.BRENT', group: 'Commodities', name: 'Brent Crude',        unit: '$',   decimals: 2, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: 75, amber: 90,  source: 'stooq',     ref: 'cb.f' },
  { code: 'GLOBAL.OIL.WTI',   group: 'Commodities', name: 'WTI Crude',          unit: '$',   decimals: 2, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: 72, amber: 87,  source: 'stooq',     ref: 'cl.f' },
  { code: 'GLOBAL.GOLD.USD',  group: 'Commodities', name: 'Gold',               unit: '$/oz',decimals: 2, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'stooq',    ref: 'xauusd' },
  { code: 'GLOBAL.SILVER',    group: 'Commodities', name: 'Silver',             unit: '$/oz',decimals: 2, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'stooq',    ref: 'xagusd' },
  { code: 'GLOBAL.COPPER',    group: 'Commodities', name: 'Copper',             unit: '$/lb',decimals: 3, freq: 'DAILY',   polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'stooq',    ref: 'hg.f' },

  // --- India macro (FRED mirrors of official series) -----------------------
  { code: 'IN.CPI.YOY',    group: 'Inflation', name: 'India CPI Inflation',     unit: '%',   decimals: 2, freq: 'MONTHLY', polarity: POLARITY.LOWER_IS_BETTER,  green: 4,  amber: 6,  source: 'fred',      ref: 'INDCPIALLMINMEI', transform: 'yoy' },
  { code: 'IN.IIP.YOY',    group: 'Growth',    name: 'India Industrial Production', unit: '%', decimals: 1, freq: 'MONTHLY', polarity: POLARITY.HIGHER_IS_BETTER, green: 5, amber: 2, source: 'fred',    ref: 'INDPROINDMISMEI', transform: 'yoy' },
  { code: 'IN.USDINR.RBI', group: 'Currency',  name: 'USD/INR (Fed reference)', unit: '₹',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.LOWER_IS_BETTER,  green: null, amber: null, source: 'fred',    ref: 'DEXINUS' },

  // --- Global monitor (FRED) ------------------------------------------------
  { code: 'US.FEDFUNDS',   group: 'Global',    name: 'US Fed Funds Target',     unit: '%',   decimals: 2, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'fred',    ref: 'DFEDTARU' },
  { code: 'US.10Y',        group: 'Global',    name: 'US 10-Year Treasury',     unit: '%',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'fred',    ref: 'DGS10' },
  { code: 'US.2Y',         group: 'Global',    name: 'US 2-Year Treasury',      unit: '%',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'fred',    ref: 'DGS2' },
  { code: 'US.CPI.YOY',    group: 'Global',    name: 'US CPI Inflation',        unit: '%',   decimals: 2, freq: 'MONTHLY', polarity: POLARITY.LOWER_IS_BETTER,  green: 2.5, amber: 4, source: 'fred',     ref: 'CPIAUCSL', transform: 'yoy' },
  { code: 'US.UNEMPLOYMENT', group: 'Global',  name: 'US Unemployment Rate',    unit: '%',   decimals: 1, freq: 'MONTHLY', polarity: POLARITY.LOWER_IS_BETTER,  green: 4,  amber: 5,  source: 'fred',      ref: 'UNRATE' },
  { code: 'EU.ECB.DEPO',   group: 'Global',    name: 'ECB Deposit Rate',        unit: '%',   decimals: 2, freq: 'MONTHLY', polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'fred',    ref: 'ECBDFR' },

  // --- India long-run (World Bank, annual) ---------------------------------
  { code: 'IN.GDP.GROWTH', group: 'Growth',    name: 'Real GDP Growth',         unit: '%',   decimals: 1, freq: 'ANNUAL',  polarity: POLARITY.HIGHER_IS_BETTER, green: 6.5, amber: 5, source: 'worldbank', ref: 'NY.GDP.MKTP.KD.ZG' },
  { code: 'IN.GDP.USD',    group: 'Growth',    name: 'Nominal GDP',             unit: '$bn', decimals: 0, freq: 'ANNUAL',  polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'worldbank', ref: 'NY.GDP.MKTP.CD', scale: 1e-9 },
  { code: 'IN.GDP.PC',     group: 'Growth',    name: 'GDP per Capita',          unit: '$',   decimals: 0, freq: 'ANNUAL',  polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'worldbank', ref: 'NY.GDP.PCAP.CD' },
  { code: 'IN.CAD.GDP',    group: 'External',  name: 'Current Account / GDP',   unit: '%',   decimals: 2, freq: 'ANNUAL',  polarity: POLARITY.HIGHER_IS_BETTER, green: -1, amber: -2.5, source: 'worldbank', ref: 'BN.CAB.XOKA.GD.ZS' },
  { code: 'IN.GFCF.GDP',   group: 'Growth',    name: 'Investment Rate (GFCF/GDP)', unit: '%', decimals: 1, freq: 'ANNUAL', polarity: POLARITY.HIGHER_IS_BETTER, green: 32, amber: 28, source: 'worldbank', ref: 'NE.GDI.FTOT.ZS' },
  { code: 'IN.EXTDEBT',    group: 'External',  name: 'External Debt',           unit: '$bn', decimals: 1, freq: 'ANNUAL',  polarity: POLARITY.LOWER_IS_BETTER,  green: null, amber: null, source: 'worldbank', ref: 'DT.DOD.DECT.CD', scale: 1e-9 },
  { code: 'IN.FDI',        group: 'External',  name: 'Net FDI Inflows',         unit: '$bn', decimals: 1, freq: 'ANNUAL',  polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'worldbank', ref: 'BX.KLT.DINV.CD.WD', scale: 1e-9 },

  // --- Manual entry ---------------------------------------------------------
  // No free API publishes these. Enter them on the `Manual` sheet; the pipeline
  // treats that sheet as just another source.
  { code: 'IN.REPO.RATE',  group: 'Monetary',  name: 'RBI Repo Rate',           unit: '%',   decimals: 2, freq: 'IRREGULAR', polarity: POLARITY.NEUTRAL,        green: null, amber: null, source: 'manual', ref: '' },
  { code: 'IN.CRR',        group: 'Monetary',  name: 'Cash Reserve Ratio',      unit: '%',   decimals: 2, freq: 'IRREGULAR', polarity: POLARITY.NEUTRAL,        green: null, amber: null, source: 'manual', ref: '' },
  { code: 'IN.GSEC.10Y',   group: 'Monetary',  name: '10-Year G-Sec Yield',     unit: '%',   decimals: 3, freq: 'DAILY',   polarity: POLARITY.NEUTRAL,          green: null, amber: null, source: 'manual', ref: '' },
  { code: 'IN.PMI.MFG',    group: 'Growth',    name: 'Manufacturing PMI',       unit: '',    decimals: 1, freq: 'MONTHLY', polarity: POLARITY.HIGHER_IS_BETTER, green: 53, amber: 50, source: 'manual', ref: '' },
  { code: 'IN.PMI.SVC',    group: 'Growth',    name: 'Services PMI',            unit: '',    decimals: 1, freq: 'MONTHLY', polarity: POLARITY.HIGHER_IS_BETTER, green: 55, amber: 50, source: 'manual', ref: '' },
  { code: 'IN.FX.RESERVES',group: 'External',  name: 'Foreign Exchange Reserves', unit: '$bn', decimals: 1, freq: 'WEEKLY', polarity: POLARITY.HIGHER_IS_BETTER, green: null, amber: null, source: 'manual', ref: '' },
];

/** Order the dashboard presents groups in. */
const GROUP_ORDER = ['Growth', 'Inflation', 'Monetary', 'Markets', 'Currency', 'External', 'Commodities', 'Global'];

/** How much history to keep per series, in observations. */
const HISTORY_LIMIT = 900;

/** Observations behind the card sparkline. */
const SPARK_POINTS = 60;

/** Observations per year, used for year-on-year lags and annualisation. */
const PERIODS_PER_YEAR = {
  DAILY: 252,
  WEEKLY: 52,
  MONTHLY: 12,
  QUARTERLY: 4,
  ANNUAL: 1,
  IRREGULAR: 12,
};

/** Look up a catalogue entry by code. */
function getIndicator(code) {
  for (let i = 0; i < CATALOGUE.length; i += 1) {
    if (CATALOGUE[i].code === code) return CATALOGUE[i];
  }
  return null;
}

/** Read a script property, returning '' when unset. */
function getProp(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

function setProp(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
}
