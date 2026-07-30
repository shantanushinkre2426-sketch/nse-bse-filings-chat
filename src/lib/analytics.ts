/**
 * Time-series analytics used across the terminal.
 *
 * Everything here is pure and operates on `SeriesPoint[]` sorted ascending by
 * date. Keeping it dependency-free means the same functions run in the ETL
 * worker, in API route handlers and in the browser for client-side overlays.
 */

export interface SeriesPoint {
  /** ISO date, `YYYY-MM-DD`. */
  date: string;
  value: number;
  isForecast?: boolean;
}

// ---------------------------------------------------------------------------
// Descriptive statistics
// ---------------------------------------------------------------------------

export function mean(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function stdev(values: readonly number[], sample = true): number {
  const n = values.length;
  if (n < (sample ? 2 : 1)) return NaN;
  const mu = mean(values);
  let acc = 0;
  for (const v of values) acc += (v - mu) ** 2;
  return Math.sqrt(acc / (n - (sample ? 1 : 0)));
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** Linear-interpolated quantile (same convention as numpy's default). */
export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * Math.min(Math.max(q, 0), 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function minMax(values: readonly number[]): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

/**
 * Where the latest reading sits within its own history, 0–100.
 *
 * This is the "historical percentile" shown on every executive card: it turns
 * an unfamiliar level (say, a 6.9% CD ratio spread) into something an analyst
 * can judge instantly.
 */
export function percentileRank(values: readonly number[], target: number): number {
  if (values.length === 0) return NaN;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < target) below += 1;
    else if (v === target) equal += 1;
  }
  return ((below + 0.5 * equal) / values.length) * 100;
}

/** Standard score of `target` against the distribution in `values`. */
export function zScore(values: readonly number[], target: number): number {
  const sd = stdev(values);
  if (!Number.isFinite(sd) || sd === 0) return 0;
  return (target - mean(values)) / sd;
}

// ---------------------------------------------------------------------------
// Transforms
// ---------------------------------------------------------------------------

export type Transform = 'level' | 'yoy' | 'qoq' | 'mom' | 'index100' | 'diff' | 'log';

/** Observations per year for each publication frequency. */
export const PERIODS_PER_YEAR: Record<string, number> = {
  DAILY: 252,
  WEEKLY: 52,
  FORTNIGHTLY: 26,
  MONTHLY: 12,
  QUARTERLY: 4,
  SEMI_ANNUAL: 2,
  ANNUAL: 1,
  IRREGULAR: 12,
};

function pctChangeOverLag(points: readonly SeriesPoint[], lag: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = lag; i < points.length; i += 1) {
    const prev = points[i - lag].value;
    if (prev === 0) continue;
    out.push({
      date: points[i].date,
      value: ((points[i].value - prev) / Math.abs(prev)) * 100,
      isForecast: points[i].isForecast,
    });
  }
  return out;
}

/** Year-on-year percentage change, lag inferred from frequency. */
export function yoy(points: readonly SeriesPoint[], frequency: string): SeriesPoint[] {
  const lag = Math.max(1, Math.round(PERIODS_PER_YEAR[frequency] ?? 12));
  return pctChangeOverLag(points, lag);
}

export function periodOverPeriod(points: readonly SeriesPoint[]): SeriesPoint[] {
  return pctChangeOverLag(points, 1);
}

/** Rebase to 100 at the first observation — the way institutions compare series. */
export function rebase(points: readonly SeriesPoint[], base = 100): SeriesPoint[] {
  const first = points.find((p) => Number.isFinite(p.value) && p.value !== 0);
  if (!first) return [];
  return points.map((p) => ({ ...p, value: (p.value / first.value) * base }));
}

export function firstDifference(points: readonly SeriesPoint[]): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = 1; i < points.length; i += 1) {
    out.push({ date: points[i].date, value: points[i].value - points[i - 1].value });
  }
  return out;
}

export function applyTransform(
  points: readonly SeriesPoint[],
  transform: Transform,
  frequency: string,
): SeriesPoint[] {
  switch (transform) {
    case 'yoy':
      return yoy(points, frequency);
    case 'qoq':
    case 'mom':
      return periodOverPeriod(points);
    case 'index100':
      return rebase(points);
    case 'diff':
      return firstDifference(points);
    case 'log':
      return points.filter((p) => p.value > 0).map((p) => ({ ...p, value: Math.log(p.value) }));
    case 'level':
    default:
      return [...points];
  }
}

// ---------------------------------------------------------------------------
// Rolling windows
// ---------------------------------------------------------------------------

export function rollingMean(points: readonly SeriesPoint[], window: number): SeriesPoint[] {
  if (window < 1) return [...points];
  const out: SeriesPoint[] = [];
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    sum += points[i].value;
    if (i >= window) sum -= points[i - window].value;
    if (i >= window - 1) out.push({ date: points[i].date, value: sum / window });
  }
  return out;
}

/**
 * Rolling annualised volatility of period-over-period log returns.
 * The convention markets desks expect: stdev of returns × √periods.
 */
export function rollingVolatility(
  points: readonly SeriesPoint[],
  window: number,
  frequency: string,
): SeriesPoint[] {
  const periods = PERIODS_PER_YEAR[frequency] ?? 12;
  const returns: SeriesPoint[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1].value;
    const curr = points[i].value;
    if (prev <= 0 || curr <= 0) continue;
    returns.push({ date: points[i].date, value: Math.log(curr / prev) });
  }
  const out: SeriesPoint[] = [];
  for (let i = window - 1; i < returns.length; i += 1) {
    const slice = returns.slice(i - window + 1, i + 1).map((r) => r.value);
    out.push({ date: returns[i].date, value: stdev(slice) * Math.sqrt(periods) * 100 });
  }
  return out;
}

/** Compound annual growth rate between the endpoints, in percent. */
export function cagr(points: readonly SeriesPoint[]): number {
  if (points.length < 2) return NaN;
  const first = points[0];
  const last = points[points.length - 1];
  if (first.value <= 0 || last.value <= 0) return NaN;
  const years =
    (new Date(last.date).getTime() - new Date(first.date).getTime()) / (365.25 * 86_400_000);
  if (years <= 0) return NaN;
  return ((last.value / first.value) ** (1 / years) - 1) * 100;
}

// ---------------------------------------------------------------------------
// Bivariate analysis
// ---------------------------------------------------------------------------

/** Inner-join two series on exact date. Only useful when calendars match. */
export function alignSeries(
  a: readonly SeriesPoint[],
  b: readonly SeriesPoint[],
): { date: string; a: number; b: number }[] {
  const index = new Map(b.map((p) => [p.date, p.value]));
  const out: { date: string; a: number; b: number }[] = [];
  for (const p of a) {
    const match = index.get(p.date);
    if (match !== undefined) out.push({ date: p.date, a: p.value, b: match });
  }
  return out;
}

/** Bucket key for a date at a given frequency, used to resample. */
function bucketKey(date: string, frequency: string): string {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  switch (frequency) {
    case 'ANNUAL':
      return `${year}`;
    case 'SEMI_ANNUAL':
      return `${year}-H${month < 6 ? 1 : 2}`;
    case 'QUARTERLY':
      return `${year}-Q${Math.floor(month / 3) + 1}`;
    case 'MONTHLY':
    case 'FORTNIGHTLY':
      return `${year}-${String(month + 1).padStart(2, '0')}`;
    case 'WEEKLY': {
      // ISO-ish week bucket: the Monday of the week the date falls in.
      const monday = new Date(d.getTime());
      const offset = (d.getUTCDay() + 6) % 7;
      monday.setUTCDate(monday.getUTCDate() - offset);
      return monday.toISOString().slice(0, 10);
    }
    default:
      return date;
  }
}

/**
 * Downsample to a coarser frequency, taking the last observation in each
 * bucket (period-end convention, as statistical agencies publish).
 */
export function resample(points: readonly SeriesPoint[], frequency: string): SeriesPoint[] {
  if (frequency === 'DAILY' || frequency === 'IRREGULAR') return [...points];

  const buckets = new Map<string, SeriesPoint>();
  for (const p of points) {
    const key = bucketKey(p.date, frequency);
    const existing = buckets.get(key);
    if (!existing || p.date >= existing.date) buckets.set(key, p);
  }
  return Array.from(buckets.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/** Rank of each frequency, coarsest last. */
const FREQUENCY_RANK: Record<string, number> = {
  DAILY: 0,
  WEEKLY: 1,
  FORTNIGHTLY: 2,
  MONTHLY: 3,
  QUARTERLY: 4,
  SEMI_ANNUAL: 5,
  ANNUAL: 6,
  IRREGULAR: 3,
};

/**
 * Join two series published on different calendars.
 *
 * Both are resampled to the coarser of the two frequencies and then matched on
 * the bucket rather than the exact date — otherwise a daily yield and a monthly
 * CPI print, whose period-end dates almost never coincide, produce a handful of
 * accidental matches and a meaningless correlation.
 */
export function alignAcrossFrequencies(
  a: readonly SeriesPoint[],
  frequencyA: string,
  b: readonly SeriesPoint[],
  frequencyB: string,
): { date: string; a: number; b: number }[] {
  const target =
    (FREQUENCY_RANK[frequencyA] ?? 3) >= (FREQUENCY_RANK[frequencyB] ?? 3) ? frequencyA : frequencyB;

  const left = resample(a, target);
  const right = resample(b, target);

  const rightByBucket = new Map(right.map((p) => [bucketKey(p.date, target), p.value]));

  const out: { date: string; a: number; b: number }[] = [];
  for (const p of left) {
    const match = rightByBucket.get(bucketKey(p.date, target));
    if (match !== undefined) out.push({ date: p.date, a: p.value, b: match });
  }
  return out;
}

export function pearson(xs: readonly number[], ys: readonly number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return NaN;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? NaN : num / den;
}

export interface RegressionResult {
  slope: number;
  intercept: number;
  r2: number;
  /** Standard error of the slope coefficient. */
  stdErr: number;
  /** t-statistic for H0: slope = 0. */
  tStat: number;
  n: number;
}

/** Ordinary least squares of y on x. */
export function linearRegression(
  xs: readonly number[],
  ys: readonly number[],
): RegressionResult {
  const n = Math.min(xs.length, ys.length);
  const empty: RegressionResult = { slope: NaN, intercept: NaN, r2: NaN, stdErr: NaN, tStat: NaN, n };
  if (n < 3) return empty;

  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  if (sxx === 0) return empty;

  const slope = sxy / sxx;
  const intercept = my - slope * mx;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i += 1) {
    const fitted = intercept + slope * xs[i];
    ssRes += (ys[i] - fitted) ** 2;
    ssTot += (ys[i] - my) ** 2;
  }
  const r2 = ssTot === 0 ? NaN : 1 - ssRes / ssTot;
  const stdErr = Math.sqrt(ssRes / (n - 2) / sxx);
  return { slope, intercept, r2, stdErr, tStat: stdErr === 0 ? NaN : slope / stdErr, n };
}

/**
 * Cross-correlation across leads and lags — the standard way to ask whether,
 * say, the PMI leads the IIP and by how many months.
 *
 * Convention: `r(lag) = corr(a[t], b[t + lag])`. A **positive** lag with a high
 * correlation therefore means `a` leads `b` by that many periods; a negative
 * lag means `b` leads `a`.
 */
export function crossCorrelation(
  a: readonly SeriesPoint[],
  b: readonly SeriesPoint[],
  maxLag = 12,
  frequencyA = 'MONTHLY',
  frequencyB = 'MONTHLY',
): { lag: number; correlation: number }[] {
  const joined = alignAcrossFrequencies(a, frequencyA, b, frequencyB);
  if (joined.length < 3) return [];
  const out: { lag: number; correlation: number }[] = [];
  for (let lag = -maxLag; lag <= maxLag; lag += 1) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < joined.length; i += 1) {
      const j = i + lag;
      if (j < 0 || j >= joined.length) continue;
      xs.push(joined[i].a);
      ys.push(joined[j].b);
    }
    if (xs.length >= 3) out.push({ lag, correlation: pearson(xs, ys) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Seasonality
// ---------------------------------------------------------------------------

export interface SeasonalFactor {
  period: number;
  label: string;
  /** Average deviation from the trailing annual mean, in percent. */
  factor: number;
  observations: number;
}

const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/**
 * Month-of-year (or quarter-of-year) seasonal factors, from a classical
 * decomposition against the centred annual moving average.
 *
 * `mode` matters and is not cosmetic. A multiplicative decomposition divides by
 * the trend, which is right for a level or a volume but nonsense for a series
 * that is already a rate: dividing a 0.3pp deviation by a 0.25% inflation trend
 * yields a "120% seasonal factor". Rate series must use `additive`, where the
 * factor is a deviation in the series' own units.
 */
export function seasonality(
  points: readonly SeriesPoint[],
  frequency: 'MONTHLY' | 'QUARTERLY' = 'MONTHLY',
  mode: 'multiplicative' | 'additive' = 'multiplicative',
): SeasonalFactor[] {
  const periodsPerYear = frequency === 'MONTHLY' ? 12 : 4;
  if (points.length < periodsPerYear * 2) return [];

  const trend = rollingMean(points, periodsPerYear);
  const trendByDate = new Map(trend.map((p) => [p.date, p.value]));

  const buckets = new Map<number, number[]>();
  for (const p of points) {
    const t = trendByDate.get(p.date);
    if (t === undefined) continue;
    if (mode === 'multiplicative' && t === 0) continue;

    const d = new Date(p.date);
    const period =
      frequency === 'MONTHLY' ? d.getUTCMonth() : Math.floor(d.getUTCMonth() / 3);
    const list = buckets.get(period) ?? [];
    list.push(mode === 'additive' ? p.value - t : ((p.value - t) / Math.abs(t)) * 100);
    buckets.set(period, list);
  }

  const out: SeasonalFactor[] = [];
  for (let period = 0; period < periodsPerYear; period += 1) {
    const list = buckets.get(period) ?? [];
    out.push({
      period,
      label: frequency === 'MONTHLY' ? MONTH_LABELS[period] : `Q${period + 1}`,
      factor: list.length ? mean(list) : 0,
      observations: list.length,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Forecasting
// ---------------------------------------------------------------------------

export interface ForecastPoint extends SeriesPoint {
  isForecast: true;
  lower: number;
  upper: number;
}

/**
 * Advance a date by `n` periods.
 *
 * Month-based frequencies snap to the last day of the target month, matching
 * the period-end convention observations are stored under. Naive month
 * arithmetic on 31 May would land on 1 July, and on 30 June it would produce
 * 30 July rather than the 31st.
 */
function addPeriods(date: Date, frequency: string, n: number): Date {
  const d = new Date(date.getTime());
  const monthEnd = (months: number) =>
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));

  switch (frequency) {
    case 'ANNUAL':
      return monthEnd(12 * n);
    case 'SEMI_ANNUAL':
      return monthEnd(6 * n);
    case 'QUARTERLY':
      return monthEnd(3 * n);
    case 'MONTHLY':
      return monthEnd(n);
    case 'FORTNIGHTLY':
      d.setUTCDate(d.getUTCDate() + 14 * n);
      return d;
    case 'WEEKLY':
      d.setUTCDate(d.getUTCDate() + 7 * n);
      return d;
    default:
      d.setUTCDate(d.getUTCDate() + n);
      return d;
  }
}

/**
 * Holt's linear trend method with a seasonal-naive correction, plus an
 * empirical prediction interval widened by √h.
 *
 * Deliberately simple and explainable: this is a baseline projection shown
 * beside official forecasts, not a claim to beat the RBI's own models. The UI
 * labels it as such.
 */
export function forecast(
  points: readonly SeriesPoint[],
  horizon: number,
  frequency: string,
  opts: { alpha?: number; beta?: number; confidence?: number } = {},
): ForecastPoint[] {
  const clean = points.filter((p) => Number.isFinite(p.value));
  if (clean.length < 4 || horizon < 1) return [];

  const alpha = opts.alpha ?? 0.4;
  const beta = opts.beta ?? 0.15;
  const z = opts.confidence === 0.99 ? 2.576 : opts.confidence === 0.8 ? 1.282 : 1.96;

  let level = clean[0].value;
  let trend = clean[1].value - clean[0].value;
  const residuals: number[] = [];

  for (let i = 1; i < clean.length; i += 1) {
    const predicted = level + trend;
    residuals.push(clean[i].value - predicted);
    const prevLevel = level;
    level = alpha * clean[i].value + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }

  // Dampen the trend so long horizons do not extrapolate to absurdity.
  const phi = 0.9;
  const sigma = stdev(residuals);
  const last = new Date(clean[clean.length - 1].date);

  const out: ForecastPoint[] = [];
  let cumulativePhi = 0;
  for (let h = 1; h <= horizon; h += 1) {
    cumulativePhi += phi ** h;
    const value = level + cumulativePhi * trend;
    const band = Number.isFinite(sigma) ? z * sigma * Math.sqrt(h) : 0;
    out.push({
      date: addPeriods(last, frequency, h).toISOString().slice(0, 10),
      value,
      isForecast: true,
      lower: value - band,
      upper: value + band,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Summary block used by cards and the API
// ---------------------------------------------------------------------------

export interface SeriesStats {
  latest: number | null;
  latestDate: string | null;
  previous: number | null;
  previousDate: string | null;
  /** Absolute change vs the previous observation. */
  change: number | null;
  /** Percentage change vs the previous observation. */
  changePercent: number | null;
  /** Change vs the observation one year earlier. */
  yoyChange: number | null;
  yoyPercent: number | null;
  /** 52-week (or trailing-year) extremes and position within them. */
  high52: number | null;
  low52: number | null;
  /** Percentile of the latest print within the full supplied history, 0–100. */
  percentile: number | null;
  zScore: number | null;
  mean: number | null;
  stdev: number | null;
  observations: number;
  /** Direction of the last move, with a dead band for effectively flat prints. */
  direction: 'up' | 'down' | 'flat';
}

const FLAT_EPSILON = 1e-9;

export function summarise(points: readonly SeriesPoint[], frequency: string): SeriesStats {
  const actual = points.filter((p) => !p.isForecast && Number.isFinite(p.value));
  const empty: SeriesStats = {
    latest: null, latestDate: null, previous: null, previousDate: null,
    change: null, changePercent: null, yoyChange: null, yoyPercent: null,
    high52: null, low52: null, percentile: null, zScore: null,
    mean: null, stdev: null, observations: 0, direction: 'flat',
  };
  if (actual.length === 0) return empty;

  const latest = actual[actual.length - 1];
  const previous = actual.length > 1 ? actual[actual.length - 2] : null;
  const values = actual.map((p) => p.value);

  const change = previous ? latest.value - previous.value : null;
  const changePercent =
    previous && previous.value !== 0 ? (change! / Math.abs(previous.value)) * 100 : null;

  const yearLag = Math.max(1, Math.round(PERIODS_PER_YEAR[frequency] ?? 12));
  const yearAgo = actual.length > yearLag ? actual[actual.length - 1 - yearLag] : null;
  const yoyChange = yearAgo ? latest.value - yearAgo.value : null;
  const yoyPercent =
    yearAgo && yearAgo.value !== 0 ? (yoyChange! / Math.abs(yearAgo.value)) * 100 : null;

  // The 52-week range must be a genuine 365-day window, not the last N
  // observations. For an irregular series such as the repo rate, "the last 12
  // prints" reaches back years and would report a low the market has not seen
  // since 2020.
  const cutoff = new Date(new Date(latest.date).getTime() - 365 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const trailing = actual.filter((p) => p.date >= cutoff);
  const { min, max } = minMax((trailing.length > 1 ? trailing : actual.slice(-2)).map((p) => p.value));

  return {
    latest: latest.value,
    latestDate: latest.date,
    previous: previous?.value ?? null,
    previousDate: previous?.date ?? null,
    change,
    changePercent,
    yoyChange,
    yoyPercent,
    high52: Number.isFinite(max) ? max : null,
    low52: Number.isFinite(min) ? min : null,
    percentile: percentileRank(values, latest.value),
    zScore: zScore(values, latest.value),
    mean: mean(values),
    stdev: stdev(values),
    observations: actual.length,
    direction:
      change === null || Math.abs(change) < FLAT_EPSILON ? 'flat' : change > 0 ? 'up' : 'down',
  };
}
