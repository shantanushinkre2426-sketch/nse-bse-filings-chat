import type { Frequency, Indicator, Prisma, Source } from '@prisma/client';

import { cached, TTL } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { FREQUENCY_LABEL, UNIT_LABEL, UNIT_SUFFIX, formatDelta, formatPercent, formatPeriod, formatValue } from '@/lib/format';
import {
  applyTransform,
  forecast as computeForecast,
  summarise,
  type SeriesPoint,
  type Transform,
} from '@/lib/analytics';
import { isoDate, stableKey } from '@/lib/utils';
import type { IndicatorCard, IndicatorMeta, SeriesResponse } from '@/types/api';

import { evaluateStatus } from './indicator-status';

/**
 * Series access layer.
 *
 * Every read of observation data in the application funnels through here so
 * that caching, vintage resolution and the level→transform pipeline behave
 * identically for the dashboard, the API, exports and the AI grounding context.
 */

export type RangeKey = '1M' | '3M' | '6M' | '1Y' | '2Y' | '5Y' | '10Y' | 'MAX';

const RANGE_DAYS: Record<RangeKey, number | null> = {
  '1M': 31,
  '3M': 92,
  '6M': 183,
  '1Y': 366,
  '2Y': 731,
  '5Y': 1_827,
  '10Y': 3_653,
  MAX: null,
};

export function isRangeKey(value: string): value is RangeKey {
  return value in RANGE_DAYS;
}

type IndicatorWithSource = Indicator & { source: Source };

/**
 * Cached rows come back from Redis as JSON, so `Date` fields arrive as strings.
 * Normalise both shapes rather than paying to rehydrate the whole record.
 */
function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** Points to keep in a card sparkline — enough shape, small enough payload. */
const SPARKLINE_POINTS: Partial<Record<Frequency, number>> = {
  DAILY: 260,
  WEEKLY: 52,
  FORTNIGHTLY: 26,
  MONTHLY: 24,
  QUARTERLY: 20,
  SEMI_ANNUAL: 12,
  ANNUAL: 12,
  IRREGULAR: 24,
};

export function toIndicatorMeta(indicator: IndicatorWithSource, isReferenceData: boolean): IndicatorMeta {
  return {
    code: indicator.code,
    name: indicator.name,
    shortName: indicator.shortName,
    description: indicator.description,
    methodology: indicator.methodology,
    category: indicator.category,
    subCategory: indicator.subCategory,
    unit: indicator.unit,
    unitLabel: UNIT_LABEL[indicator.unit],
    frequency: indicator.frequency,
    frequencyLabel: FREQUENCY_LABEL[indicator.frequency],
    polarity: indicator.polarity,
    decimals: indicator.decimals,
    isKeyIndicator: indicator.isKeyIndicator,
    displayOrder: indicator.displayOrder,
    thresholdGreen: indicator.thresholdGreen,
    thresholdAmber: indicator.thresholdAmber,
    source: {
      code: indicator.source.code,
      name: indicator.source.name,
      shortName: indicator.source.shortName,
      tier: indicator.source.tier,
      homepage: indicator.source.homepage,
      datasetUrl: indicator.source.datasetUrl,
      licence: indicator.source.licence,
    },
    lastObservedAt: toIso(indicator.lastObservedAt),
    lastRefreshedAt: toIso(indicator.lastRefreshedAt),
    nextReleaseAt: toIso(indicator.nextReleaseAt),
    isReferenceData,
  };
}

/**
 * Latest-vintage observations for one indicator.
 *
 * Revisions are collapsed here: when the same period carries several vintages,
 * the most recently published one wins. Callers wanting the revision history
 * itself use `loadVintages`.
 */
async function loadPointsUncached(
  indicatorId: string,
  since: Date | null,
): Promise<SeriesPoint[]> {
  const where: Prisma.ObservationWhereInput = { indicatorId };
  if (since) where.date = { gte: since };

  const rows = await prisma.observation.findMany({
    where,
    orderBy: [{ date: 'asc' }, { vintage: 'asc' }],
    select: { date: true, value: true, isForecast: true },
  });

  const byDate = new Map<string, SeriesPoint>();
  for (const row of rows) {
    const date = isoDate(row.date);
    byDate.set(date, { date, value: row.value, isForecast: row.isForecast });
  }
  return Array.from(byDate.values());
}

function sinceForRange(range: RangeKey): Date | null {
  const days = RANGE_DAYS[range];
  if (days === null) return null;
  return new Date(Date.now() - days * 86_400_000);
}

export async function getIndicator(code: string): Promise<IndicatorWithSource | null> {
  const row = await cached(`indicator:${code}`, TTL.reference, async () =>
    prisma.indicator.findUnique({ where: { code }, include: { source: true } }),
  );
  if (!row) return null;

  // Revive the dates the JSON cache flattened, so callers can rely on the
  // Prisma types regardless of whether this was a hit or a miss.
  return {
    ...row,
    lastObservedAt: row.lastObservedAt ? new Date(row.lastObservedAt) : null,
    lastRefreshedAt: row.lastRefreshedAt ? new Date(row.lastRefreshedAt) : null,
    nextReleaseAt: row.nextReleaseAt ? new Date(row.nextReleaseAt) : null,
  };
}

/** True when the most recent observations were written by the baseline connector. */
async function isReferenceOnly(indicatorId: string, connector: string | null): Promise<boolean> {
  // The catalogue records which connector owns the series; `baseline` and
  // `derived`-on-baseline series are reference data by construction. For live
  // connectors we check whether the last successful run actually resolved.
  if (connector === 'baseline') return true;
  if (!connector) return true;

  const lastGood = await prisma.etlRun.findFirst({
    where: { connector, status: { in: ['SUCCESS', 'PARTIAL'] } },
    orderBy: { startedAt: 'desc' },
    select: { resolvedVia: true },
  });
  return !lastGood || lastGood.resolvedVia === 'baseline';
}

export interface SeriesQuery {
  code: string;
  range?: RangeKey;
  transform?: Transform;
  /** Number of periods of baseline projection to append. */
  forecastHorizon?: number;
  /** Rolling mean window in periods; 0 disables. */
  smooth?: number;
}

export async function getSeries(query: SeriesQuery): Promise<SeriesResponse | null> {
  const range = query.range ?? '5Y';
  const transform = query.transform ?? 'level';
  const key = `series:${query.code}:${stableKey({
    range,
    transform,
    f: query.forecastHorizon,
    s: query.smooth,
  })}`;

  return cached(key, TTL.macro, async () => {
    const indicator = await getIndicator(query.code);
    if (!indicator) return null;

    // A YoY transform consumes a year of history, so widen the window before
    // slicing rather than after — otherwise the first year of the chart is lost.
    const needsLookback = transform === 'yoy';
    const since = sinceForRange(range);
    const fetchSince =
      since && needsLookback ? new Date(since.getTime() - 400 * 86_400_000) : since;

    const raw = await loadPointsUncached(indicator.id, fetchSince);
    if (raw.length === 0) {
      return {
        meta: toIndicatorMeta(indicator, true),
        points: [],
        stats: summarise([], indicator.frequency),
        transform,
        range,
      } satisfies SeriesResponse;
    }

    let points = applyTransform(raw, transform, indicator.frequency);
    if (since) points = points.filter((p) => new Date(p.date) >= since);
    if (query.smooth && query.smooth > 1) {
      const { rollingMean } = await import('@/lib/analytics');
      points = rollingMean(points, query.smooth);
    }

    const stats = summarise(points, indicator.frequency);
    const referenceData = await isReferenceOnly(indicator.id, indicator.connector);

    const response: SeriesResponse = {
      meta: toIndicatorMeta(indicator, referenceData),
      points,
      stats,
      transform,
      range,
    };

    if (query.forecastHorizon && query.forecastHorizon > 0) {
      response.forecast = computeForecast(points, query.forecastHorizon, indicator.frequency);
    }

    return response;
  });
}

/** Build the executive-summary tile for one indicator. */
export async function getIndicatorCard(code: string): Promise<IndicatorCard | null> {
  return cached(`card:${code}`, TTL.board, async () => {
    const indicator = await getIndicator(code);
    if (!indicator) return null;

    // Cards need a full history for the percentile, but only a tail for the
    // sparkline; one read serves both.
    const all = await loadPointsUncached(indicator.id, null);
    const stats = summarise(all, indicator.frequency);
    const tail = SPARKLINE_POINTS[indicator.frequency] ?? 24;
    const sparkline = all.slice(-tail);

    const evaluation = evaluateStatus(stats, {
      polarity: indicator.polarity,
      thresholdGreen: indicator.thresholdGreen,
      thresholdAmber: indicator.thresholdAmber,
      decimals: indicator.decimals,
      unitSuffix: UNIT_SUFFIX[indicator.unit],
    });

    const referenceData = await isReferenceOnly(indicator.id, indicator.connector);

    return {
      meta: toIndicatorMeta(indicator, referenceData),
      stats,
      status: evaluation.status,
      statusReason: evaluation.reason,
      sparkline,
      display: {
        value: formatValue(stats.latest, indicator.unit, indicator.decimals),
        previous: formatValue(stats.previous, indicator.unit, indicator.decimals),
        change: formatDelta(stats.change, indicator.decimals, UNIT_SUFFIX[indicator.unit]),
        changePercent: formatPercent(stats.changePercent, 2),
        period: stats.latestDate ? formatPeriod(stats.latestDate, indicator.frequency) : '—',
      },
    } satisfies IndicatorCard;
  });
}

/** Cards for many codes, preserving the requested order and dropping misses. */
export async function getIndicatorCards(codes: readonly string[]): Promise<IndicatorCard[]> {
  const cards = await Promise.all(codes.map((code) => getIndicatorCard(code)));
  return cards.filter((c): c is IndicatorCard => c !== null);
}

/**
 * Revision history for a period: every vintage ever published.
 * Surfaced on the indicator detail page for series the NSO restates.
 */
export async function getVintages(
  code: string,
  limit = 200,
): Promise<{ date: string; vintage: string; value: number }[]> {
  const indicator = await getIndicator(code);
  if (!indicator) return [];

  const rows = await prisma.observation.findMany({
    where: { indicatorId: indicator.id },
    orderBy: [{ date: 'desc' }, { vintage: 'desc' }],
    take: limit,
    select: { date: true, vintage: true, value: true },
  });

  return rows.map((r) => ({
    date: isoDate(r.date),
    vintage: isoDate(r.vintage),
    value: r.value,
  }));
}
