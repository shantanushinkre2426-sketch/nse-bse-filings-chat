import type { Frequency, Unit } from '@prisma/client';

/**
 * Number, unit and date presentation.
 *
 * Indian financial convention is the default: the 2-2-3 digit grouping
 * (`1,23,456`), crore/lakh-crore magnitudes, and FY labelling that runs
 * April–March.
 */

const IN_LOCALE = 'en-IN';

export function formatNumber(
  value: number | null | undefined,
  decimals = 2,
  locale: string = IN_LOCALE,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Compact magnitudes for axis ticks and dense tables. */
export function formatCompact(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${(value / 1e7).toFixed(decimals)}Cr`;
  if (abs >= 1e5) return `${(value / 1e5).toFixed(decimals)}L`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(decimals)}K`;
  return value.toFixed(abs < 10 ? decimals : 0);
}

export const UNIT_SUFFIX: Record<Unit, string> = {
  PERCENT: '%',
  PERCENT_YOY: '%',
  INDEX: '',
  INR_CRORE: ' cr',
  INR_LAKH_CRORE: ' lakh cr',
  USD_BILLION: 'bn',
  USD_MILLION: 'mn',
  INR: '',
  USD: '',
  BASIS_POINTS: 'bp',
  RATIO: 'x',
  COUNT: '',
  MILLION_UNITS: 'mn',
  THOUSAND_UNITS: 'k',
  MM: 'mm',
  PERCENT_OF_GDP: '% of GDP',
  BBL_PER_DAY: ' b/d',
  MEGAWATT: ' MW',
  TERAWATT_HOUR: ' TWh',
  TONNES_MILLION: ' mt',
  POINTS: '',
};

const UNIT_PREFIX: Partial<Record<Unit, string>> = {
  INR_CRORE: '₹',
  INR_LAKH_CRORE: '₹',
  INR: '₹',
  USD: '$',
  USD_BILLION: '$',
  USD_MILLION: '$',
};

/** Short axis/legend label for a unit, e.g. "% YoY" or "₹ lakh crore". */
export const UNIT_LABEL: Record<Unit, string> = {
  PERCENT: '%',
  PERCENT_YOY: '% YoY',
  INDEX: 'Index',
  INR_CRORE: '₹ crore',
  INR_LAKH_CRORE: '₹ lakh crore',
  USD_BILLION: 'US$ bn',
  USD_MILLION: 'US$ mn',
  INR: '₹',
  USD: 'US$',
  BASIS_POINTS: 'bps',
  RATIO: 'ratio',
  COUNT: 'count',
  MILLION_UNITS: 'mn units',
  THOUSAND_UNITS: "'000 units",
  MM: 'mm',
  PERCENT_OF_GDP: '% of GDP',
  BBL_PER_DAY: 'b/d',
  MEGAWATT: 'MW',
  TERAWATT_HOUR: 'TWh',
  TONNES_MILLION: 'mn tonnes',
  POINTS: 'pts',
};

/**
 * Units that are already a rate or a ratio.
 *
 * These need different statistics from a level series: a "percentage change in
 * an inflation rate" is technically computable and analytically useless, and
 * compound growth or log-return volatility of a rate is meaningless. Callers
 * use this to switch to percentage-point differences and to suppress the
 * statistics that do not apply.
 */
export function isRateUnit(unit: Unit): boolean {
  return (
    unit === 'PERCENT' ||
    unit === 'PERCENT_YOY' ||
    unit === 'PERCENT_OF_GDP' ||
    unit === 'BASIS_POINTS' ||
    unit === 'RATIO'
  );
}

export function formatValue(
  value: number | null | undefined,
  unit: Unit,
  decimals = 2,
  opts: { compact?: boolean; locale?: string } = {},
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const prefix = UNIT_PREFIX[unit] ?? '';
  const suffix = UNIT_SUFFIX[unit];
  const body = opts.compact
    ? formatCompact(value, decimals)
    : formatNumber(value, decimals, opts.locale);
  return `${prefix}${body}${suffix}`;
}

/** Signed change with an explicit `+` so direction reads at a glance. */
export function formatDelta(value: number | null | undefined, decimals = 2, suffix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatNumber(value, decimals)}${suffix}`;
}

export function formatPercent(value: number | null | undefined, decimals = 2): string {
  return formatDelta(value, decimals, '%');
}

/** Basis points, the convention for rate and yield moves. */
export function formatBps(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const bps = value * 100;
  return `${bps > 0 ? '+' : ''}${bps.toFixed(0)}bp`;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function toDate(input: Date | string): Date {
  return input instanceof Date ? input : new Date(input);
}

export function formatDate(input: Date | string | null | undefined): string {
  if (!input) return '—';
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatMonth(input: Date | string | null | undefined): string {
  if (!input) return '—';
  const d = toDate(input);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatDateTime(input: Date | string | null | undefined): string {
  if (!input) return '—';
  const d = toDate(input);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${formatDate(d)} ${hh}:${mm} UTC`;
}

/**
 * Indian fiscal year label for a date: April 2026 → "FY27".
 */
export function fiscalYearLabel(input: Date | string): string {
  const d = toDate(input);
  const startYear = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `FY${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** Fiscal quarter label: Q1 runs Apr–Jun. */
export function fiscalQuarterLabel(input: Date | string): string {
  const d = toDate(input);
  const q = Math.floor(((d.getUTCMonth() + 9) % 12) / 3) + 1;
  return `Q${q} ${fiscalYearLabel(d)}`;
}

/** Period label appropriate to the series' publication frequency. */
export function formatPeriod(input: Date | string, frequency: Frequency): string {
  const d = toDate(input);
  switch (frequency) {
    case 'ANNUAL':
      return fiscalYearLabel(d);
    case 'QUARTERLY':
      return fiscalQuarterLabel(d);
    case 'SEMI_ANNUAL':
      return `H${d.getUTCMonth() < 6 ? 1 : 2} ${d.getUTCFullYear()}`;
    case 'MONTHLY':
      return formatMonth(d);
    default:
      return formatDate(d);
  }
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  FORTNIGHTLY: 'Fortnightly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  SEMI_ANNUAL: 'Semi-annual',
  ANNUAL: 'Annual',
  IRREGULAR: 'Irregular',
};

/** "3h ago", "2d ago" — used on the freshness chip of every card. */
export function relativeTime(input: Date | string | null | undefined, now = new Date()): string {
  if (!input) return '—';
  const d = toDate(input);
  const seconds = Math.round((now.getTime() - d.getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '—';
  if (seconds < 0) return 'in ' + relativeTime(new Date(now.getTime() * 2 - d.getTime()), now);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

/** Countdown for the economic calendar: "3d 04h" / "01:22:13". */
export function countdown(target: Date | string, now = new Date()): string {
  const ms = toDate(target).getTime() - now.getTime();
  if (ms <= 0) return 'Released';
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${String(hours).padStart(2, '0')}h`;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
