import type { Category, Frequency, Indicator, Polarity, Source, Unit } from '@prisma/client';

import { BASELINE_BY_CODE, expandBaseline } from '@/data/baseline';
import { FIXED_RELEASES, generateReleases } from '@/data/calendar';
import { INDICATORS } from '@/data/indicators';
import { SOURCES } from '@/data/sources';
import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { log } from '@/lib/logger';

/**
 * Read layer.
 *
 * The terminal runs in one of two modes:
 *
 *   **Database mode** — the normal deployment. Postgres holds vintaged
 *   observations, the ETL writes to it, users have accounts, alerts fire.
 *
 *   **Demo mode** — no `DATABASE_URL`. Everything is served from the bundled
 *   catalogue and reference dataset held in memory. The board, every section,
 *   every indicator page, the calendar and the analytics workbench all work;
 *   what needs persistence (accounts, alerts, pins, saved layouts, revision
 *   history) is disabled rather than faked.
 *
 * Demo mode exists so the application can be deployed and looked at with zero
 * configuration — one click, no database to provision. It is not a lesser
 * codebase path: the same services, statistics and components run over it.
 */

const logger = log('data-source');

/** True when no database is configured and the bundled dataset is in use. */
export function isDemoMode(): boolean {
  const e = env();
  if (e.DEMO_MODE) return true;
  return !e.DATABASE_URL || e.DATABASE_URL.trim() === '';
}

// ---------------------------------------------------------------------------
// In-memory catalogue, built once per process
// ---------------------------------------------------------------------------

type IndicatorWithSource = Indicator & { source: Source };

interface MemoryIndex {
  indicators: IndicatorWithSource[];
  byCode: Map<string, IndicatorWithSource>;
  observations: Map<string, { date: Date; value: number }[]>;
}

const globalForMemory = globalThis as unknown as { __memoryIndex?: MemoryIndex };

function parseIsoDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

/**
 * Build the in-memory index from the bundled data modules.
 *
 * Shapes are constructed to match the Prisma row types exactly, so every
 * consumer downstream is unaware of which mode it is running in.
 */
function buildMemoryIndex(): MemoryIndex {
  const now = new Date();

  const sources = new Map<string, Source>();
  for (const seed of SOURCES) {
    sources.set(seed.code, {
      id: `src_${seed.code}`,
      code: seed.code,
      name: seed.name,
      shortName: seed.shortName,
      tier: seed.tier,
      homepage: seed.homepage ?? null,
      datasetUrl: seed.datasetUrl ?? null,
      licence: seed.licence ?? null,
      typicalLagDays: seed.typicalLagDays ?? null,
      createdAt: now,
      updatedAt: now,
    });
  }

  const indicators: IndicatorWithSource[] = [];
  const observations = new Map<string, { date: Date; value: number }[]>();

  for (const seed of INDICATORS) {
    const source = sources.get(seed.sourceCode);
    if (!source) continue;

    const baseline = BASELINE_BY_CODE.get(seed.code);
    const points = baseline ? expandBaseline(baseline) : [];
    const lastObserved = points.length ? parseIsoDate(points[points.length - 1].date) : null;

    const indicator: IndicatorWithSource = {
      id: `ind_${seed.code}`,
      code: seed.code,
      name: seed.name,
      shortName: seed.shortName,
      description: seed.description ?? null,
      methodology: seed.methodology ?? null,
      category: seed.category as Category,
      subCategory: seed.subCategory ?? null,
      unit: seed.unit as Unit,
      frequency: seed.frequency as Frequency,
      polarity: (seed.polarity ?? 'NEUTRAL') as Polarity,
      decimals: seed.decimals ?? 2,
      scale: 1,
      seasonallyAdjusted: seed.seasonallyAdjusted ?? false,
      isKeyIndicator: seed.isKeyIndicator ?? false,
      displayOrder: seed.displayOrder ?? 1000,
      thresholdGreen: seed.thresholdGreen ?? null,
      thresholdAmber: seed.thresholdAmber ?? null,
      sourceId: source.id,
      connector: seed.connector ?? null,
      providerRef: seed.providerRef ?? null,
      fallbackRefs: seed.fallbackRefs ?? [],
      lastObservedAt: lastObserved,
      lastRefreshedAt: now,
      nextReleaseAt: nextReleaseFrom(lastObserved, seed.frequency, source.typicalLagDays ?? 0),
      createdAt: now,
      updatedAt: now,
      source,
    };

    indicators.push(indicator);
    observations.set(
      indicator.id,
      points.map((p) => ({ date: parseIsoDate(p.date), value: p.value })),
    );
  }

  indicators.sort((a, b) => a.displayOrder - b.displayOrder);

  logger.info(
    { indicators: indicators.length, observations: Array.from(observations.values()).reduce((n, p) => n + p.length, 0) },
    'demo mode: in-memory catalogue built',
  );

  return {
    indicators,
    byCode: new Map(indicators.map((i) => [i.code, i])),
    observations,
  };
}

function memory(): MemoryIndex {
  globalForMemory.__memoryIndex ??= buildMemoryIndex();
  return globalForMemory.__memoryIndex;
}

/** Expected publication date of the next print, from cadence plus source lag. */
function nextReleaseFrom(lastObserved: Date | null, frequency: string, lagDays: number): Date | null {
  if (!lastObserved) return null;
  const next = new Date(lastObserved.getTime());
  switch (frequency) {
    case 'ANNUAL': next.setUTCFullYear(next.getUTCFullYear() + 1); break;
    case 'SEMI_ANNUAL': next.setUTCMonth(next.getUTCMonth() + 6); break;
    case 'QUARTERLY': next.setUTCMonth(next.getUTCMonth() + 3); break;
    case 'MONTHLY': next.setUTCMonth(next.getUTCMonth() + 1); break;
    case 'FORTNIGHTLY': next.setUTCDate(next.getUTCDate() + 14); break;
    case 'WEEKLY': next.setUTCDate(next.getUTCDate() + 7); break;
    case 'DAILY': next.setUTCDate(next.getUTCDate() + 1); break;
    default: return null;
  }
  next.setUTCDate(next.getUTCDate() + lagDays);
  return next;
}

// ---------------------------------------------------------------------------
// Read API — the only thing services should call
// ---------------------------------------------------------------------------

export async function findIndicatorByCode(code: string): Promise<IndicatorWithSource | null> {
  if (isDemoMode()) return memory().byCode.get(code) ?? null;
  return prisma.indicator.findUnique({ where: { code }, include: { source: true } });
}

export async function findKeyIndicatorCodes(): Promise<string[]> {
  if (isDemoMode()) {
    return memory().indicators.filter((i) => i.isKeyIndicator).map((i) => i.code);
  }
  const rows = await prisma.indicator.findMany({
    where: { isKeyIndicator: true },
    orderBy: { displayOrder: 'asc' },
    select: { code: true },
  });
  return rows.map((r) => r.code);
}

export interface StalenessRow {
  code: string;
  shortName: string;
  frequency: Frequency;
  lastObservedAt: Date | null;
}

export async function findKeyIndicatorFreshness(): Promise<StalenessRow[]> {
  if (isDemoMode()) {
    return memory()
      .indicators.filter((i) => i.isKeyIndicator)
      .map((i) => ({
        code: i.code,
        shortName: i.shortName,
        frequency: i.frequency,
        lastObservedAt: i.lastObservedAt,
      }));
  }
  return prisma.indicator.findMany({
    where: { isKeyIndicator: true },
    select: { code: true, shortName: true, frequency: true, lastObservedAt: true },
  });
}

/**
 * Observations for one indicator, ascending by date, vintages already
 * collapsed to the latest print per period.
 */
export async function findObservations(
  indicatorId: string,
  since: Date | null,
): Promise<{ date: Date; value: number; isForecast: boolean }[]> {
  if (isDemoMode()) {
    const points = memory().observations.get(indicatorId) ?? [];
    const filtered = since ? points.filter((p) => p.date >= since) : points;
    return filtered.map((p) => ({ date: p.date, value: p.value, isForecast: false }));
  }

  const rows = await prisma.observation.findMany({
    where: { indicatorId, ...(since ? { date: { gte: since } } : {}) },
    orderBy: [{ date: 'asc' }, { vintage: 'asc' }],
    select: { date: true, value: true, isForecast: true },
  });

  // A later vintage for the same period supersedes the earlier one.
  const byDate = new Map<string, { date: Date; value: number; isForecast: boolean }>();
  for (const row of rows) byDate.set(row.date.toISOString().slice(0, 10), row);
  return Array.from(byDate.values());
}

export interface CatalogueRow {
  code: string;
  name: string;
  shortName: string;
  category: Category;
  subCategory: string | null;
  unit: Unit;
  frequency: Frequency;
  isKeyIndicator: boolean;
  lastObservedAt: Date | null;
  source: { shortName: string; tier: Source['tier'] };
}

export async function findCatalogue(filter: {
  q?: string;
  category?: string;
  keyOnly?: boolean;
  limit: number;
}): Promise<CatalogueRow[]> {
  if (isDemoMode()) {
    const needle = filter.q?.toLowerCase();
    return memory()
      .indicators.filter((i) => {
        if (filter.category && i.category !== filter.category) return false;
        if (filter.keyOnly !== undefined && i.isKeyIndicator !== filter.keyOnly) return false;
        if (!needle) return true;
        return (
          i.name.toLowerCase().includes(needle) ||
          i.shortName.toLowerCase().includes(needle) ||
          i.code.toLowerCase().includes(needle) ||
          (i.subCategory ?? '').toLowerCase().includes(needle)
        );
      })
      .slice(0, filter.limit)
      .map((i) => ({
        code: i.code,
        name: i.name,
        shortName: i.shortName,
        category: i.category,
        subCategory: i.subCategory,
        unit: i.unit,
        frequency: i.frequency,
        isKeyIndicator: i.isKeyIndicator,
        lastObservedAt: i.lastObservedAt,
        source: { shortName: i.source.shortName, tier: i.source.tier },
      }));
  }

  return prisma.indicator.findMany({
    where: {
      ...(filter.category ? { category: filter.category as Category } : {}),
      ...(filter.keyOnly !== undefined ? { isKeyIndicator: filter.keyOnly } : {}),
      ...(filter.q
        ? {
            OR: [
              { name: { contains: filter.q, mode: 'insensitive' as const } },
              { shortName: { contains: filter.q, mode: 'insensitive' as const } },
              { code: { contains: filter.q.toUpperCase() } },
              { subCategory: { contains: filter.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
    take: filter.limit,
    select: {
      code: true, name: true, shortName: true, category: true, subCategory: true,
      unit: true, frequency: true, isKeyIndicator: true, lastObservedAt: true,
      source: { select: { shortName: true, tier: true } },
    },
  });
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

export interface ReleaseRow {
  id: string;
  title: string;
  region: string;
  scheduledAt: Date;
  period: string | null;
  importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  consensus: number | null;
  previous: number | null;
  actual: number | null;
  unitLabel: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  notes: string | null;
  indicator: { code: string; unit: Unit } | null;
}

/** Generate the calendar from the recurrence rules, as the seed script does. */
function memoryReleases(): ReleaseRow[] {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
  const index = memory().byCode;

  const generated: ReleaseRow[] = generateReleases(from, 14).map((event, i) => {
    const indicator = event.indicatorCode ? index.get(event.indicatorCode) : undefined;
    return {
      id: `gen_${i}`,
      title: event.title,
      region: event.region,
      scheduledAt: event.scheduledAt,
      period: event.period,
      importance: event.importance,
      consensus: null,
      previous: null,
      actual: null,
      unitLabel: null,
      sourceName: event.sourceName,
      sourceUrl: event.sourceUrl ?? null,
      notes: null,
      indicator: indicator ? { code: indicator.code, unit: indicator.unit } : null,
    };
  });

  const fixed: ReleaseRow[] = FIXED_RELEASES.map((event, i) => {
    const indicator = event.indicatorCode ? index.get(event.indicatorCode) : undefined;
    return {
      id: `fix_${i}`,
      title: event.title,
      region: event.region,
      scheduledAt: new Date(event.scheduledAt),
      period: event.period ?? null,
      importance: event.importance,
      consensus: null,
      previous: null,
      actual: null,
      unitLabel: null,
      sourceName: event.sourceName,
      sourceUrl: null,
      notes: event.notes ?? null,
      indicator: indicator ? { code: indicator.code, unit: indicator.unit } : null,
    };
  });

  return [...generated, ...fixed].sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
}

const RELEASE_SELECT = {
  id: true, title: true, region: true, scheduledAt: true, period: true,
  importance: true, consensus: true, previous: true, actual: true,
  unitLabel: true, sourceName: true, sourceUrl: true, notes: true,
  indicator: { select: { code: true, unit: true } },
} as const;

export async function findUpcomingReleases(filter: {
  limit: number;
  region?: string;
  days?: number;
}): Promise<ReleaseRow[]> {
  const now = new Date();

  if (isDemoMode()) {
    const cutoff = filter.days ? new Date(now.getTime() + filter.days * 86_400_000) : null;
    return memoryReleases()
      .filter((e) => e.scheduledAt >= now)
      .filter((e) => (filter.region ? e.region === filter.region : true))
      .filter((e) => (cutoff ? e.scheduledAt <= cutoff : true))
      .slice(0, filter.limit);
  }

  return prisma.releaseEvent.findMany({
    where: {
      scheduledAt: filter.days
        ? { gte: now, lte: new Date(now.getTime() + filter.days * 86_400_000) }
        : { gte: now },
      ...(filter.region ? { region: filter.region } : {}),
    },
    orderBy: { scheduledAt: 'asc' },
    take: filter.limit,
    select: RELEASE_SELECT,
  });
}

export async function findRecentReleases(limit: number): Promise<ReleaseRow[]> {
  const now = new Date();

  if (isDemoMode()) {
    return memoryReleases()
      .filter((e) => e.scheduledAt < now)
      .sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime())
      .slice(0, limit);
  }

  return prisma.releaseEvent.findMany({
    where: { scheduledAt: { lt: now } },
    orderBy: { scheduledAt: 'desc' },
    take: limit,
    select: RELEASE_SELECT,
  });
}

export async function findNextReleaseFor(indicatorCode: string): Promise<ReleaseRow | null> {
  if (isDemoMode()) {
    const now = new Date();
    return (
      memoryReleases().find((e) => e.indicator?.code === indicatorCode && e.scheduledAt >= now) ?? null
    );
  }

  return prisma.releaseEvent.findFirst({
    where: { indicator: { code: indicatorCode }, scheduledAt: { gte: new Date() } },
    orderBy: { scheduledAt: 'asc' },
    select: RELEASE_SELECT,
  });
}

/**
 * Whether the newest data came from the bundled reference dataset.
 * Always true in demo mode — that is the only thing it has.
 */
export async function isReferenceOnly(connector: string | null): Promise<boolean> {
  if (isDemoMode()) return true;
  if (connector === 'baseline' || !connector) return true;

  const lastGood = await prisma.etlRun.findFirst({
    where: { connector, status: { in: ['SUCCESS', 'PARTIAL'] } },
    orderBy: { startedAt: 'desc' },
    select: { resolvedVia: true },
  });
  return !lastGood || lastGood.resolvedVia === 'baseline';
}
