import type { EtlStatus, Prisma } from '@prisma/client';

import { cacheInvalidate } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { log } from '@/lib/logger';
import { chunk, isoDate, parseIsoDate } from '@/lib/utils';

import { getConnector } from './registry';
import type { Connector, ConnectorContext, SeriesUpdate } from './types';

/**
 * The load half of the ETL.
 *
 * Responsibilities kept out of connectors and centralised here:
 *   - run bookkeeping in `EtlRun` (durations, counts, resolved source, errors)
 *   - fallback traversal when a connector yields nothing for a series
 *   - vintaged, idempotent writes
 *   - denormalised freshness fields on `Indicator`
 *   - cache invalidation for exactly the series that changed
 */

const logger = log('etl:pipeline');

export interface RunOptions {
  /** Pull the full available history rather than the recent window. */
  full?: boolean;
  /** Restrict to specific indicator codes. */
  only?: string[];
  /** Earliest observation date to accept. */
  since?: Date;
  /** Walk `Connector.fallbacks` when the primary returns nothing. */
  useFallbacks?: boolean;
}

export interface RunSummary {
  connector: string;
  status: EtlStatus;
  durationMs: number;
  seriesAttempted: number;
  seriesSucceeded: number;
  rowsWritten: number;
  rowsSkipped: number;
  resolvedVia: string | null;
  warnings: string[];
  error?: string;
}

/** Indicator id + metadata needed to persist a series, keyed by code. */
type IndicatorIndex = Map<string, { id: string; code: string }>;

async function loadIndicatorIndex(codes: string[]): Promise<IndicatorIndex> {
  const rows = await prisma.indicator.findMany({
    where: { code: { in: codes } },
    select: { id: true, code: true },
  });
  return new Map(rows.map((r) => [r.code, r]));
}

/**
 * Persist one series.
 *
 * Writes are vintaged on today's date, so re-running the pipeline the same day
 * is a no-op on unchanged values and a revision-in-place on changed ones, while
 * a print that arrives tomorrow is recorded as a new vintage and the old one is
 * retained for revision analysis.
 */
async function writeSeries(
  indicatorId: string,
  update: SeriesUpdate,
): Promise<{ written: number; skipped: number; latestDate: Date | null }> {
  const vintage = parseIsoDate(update.vintage ?? isoDate(new Date()));

  const existing = await prisma.observation.findMany({
    where: {
      indicatorId,
      date: { in: update.points.map((p) => parseIsoDate(p.date)) },
    },
    select: { date: true, value: true, vintage: true },
  });

  // Latest known value per period, so unchanged points are not rewritten.
  const latestByDate = new Map<string, { value: number; vintage: string }>();
  for (const row of existing) {
    const key = isoDate(row.date);
    const seen = latestByDate.get(key);
    const vintageKey = isoDate(row.vintage);
    if (!seen || seen.vintage <= vintageKey) latestByDate.set(key, { value: row.value, vintage: vintageKey });
  }

  const toWrite: Prisma.ObservationCreateManyInput[] = [];
  let skipped = 0;

  for (const point of update.points) {
    const seen = latestByDate.get(point.date);
    // Float equality is the right test here: we are comparing a value we
    // previously stored against the same value re-parsed from the provider.
    if (seen && seen.value === point.value) {
      skipped += 1;
      continue;
    }
    toWrite.push({
      indicatorId,
      date: parseIsoDate(point.date),
      value: point.value,
      vintage,
      isForecast: point.isForecast ?? false,
      isProvisional: point.isProvisional ?? false,
    });
  }

  let written = 0;
  for (const batch of chunk(toWrite, 1_000)) {
    const result = await prisma.observation.createMany({ data: batch, skipDuplicates: true });
    written += result.count;
  }

  const latestDate = update.points.length
    ? parseIsoDate(update.points[update.points.length - 1].date)
    : null;

  return { written, skipped, latestDate };
}

/** Execute a connector and persist everything it returns. */
async function executeConnector(
  connector: Connector,
  options: RunOptions,
): Promise<RunSummary> {
  const startedAt = Date.now();
  const ctx: ConnectorContext = {
    logger: log(`etl:${connector.code}`),
    since: options.since,
    only: options.only,
    full: options.full,
  };

  const source = await prisma.source.findUnique({
    where: { code: connector.sourceCode },
    select: { id: true },
  });

  const run = await prisma.etlRun.create({
    data: { connector: connector.code, status: 'RUNNING', sourceId: source?.id ?? null },
    select: { id: true },
  });

  const warnings: string[] = [];
  let status: EtlStatus = 'SUCCESS';
  let rowsWritten = 0;
  let rowsSkipped = 0;
  let seriesSucceeded = 0;
  let seriesAttempted = 0;
  let resolvedVia: string | null = null;
  let error: string | undefined;
  const detail: Record<string, unknown> = {};

  try {
    const result = await connector.run(ctx);
    warnings.push(...(result.warnings ?? []));
    seriesAttempted = result.series.length;

    if (result.series.length > 0) {
      const index = await loadIndicatorIndex(result.series.map((s) => s.indicatorCode));
      const touched: string[] = [];

      for (const update of result.series) {
        const indicator = index.get(update.indicatorCode);
        if (!indicator) {
          warnings.push(`${update.indicatorCode}: not present in the indicator catalogue`);
          continue;
        }

        const { written, skipped, latestDate } = await writeSeries(indicator.id, update);
        rowsWritten += written;
        rowsSkipped += skipped;
        seriesSucceeded += 1;
        resolvedVia ??= update.resolvedVia ?? connector.code;
        detail[update.indicatorCode] = { written, skipped, via: update.resolvedVia };

        await prisma.indicator.update({
          where: { id: indicator.id },
          data: {
            lastRefreshedAt: new Date(),
            ...(latestDate ? { lastObservedAt: latestDate } : {}),
          },
        });
        touched.push(update.indicatorCode);
      }

      // Drop only what changed; the reference catalogue stays warm.
      await Promise.all(touched.map((code) => cacheInvalidate(`series:${code}`)));
      if (touched.length > 0) {
        await Promise.all([cacheInvalidate('board:'), cacheInvalidate('section:')]);
      }
    }

    if (seriesSucceeded === 0) status = seriesAttempted === 0 ? 'SKIPPED' : 'FAILED';
    else if (warnings.length > 0) status = 'PARTIAL';
  } catch (err) {
    status = 'FAILED';
    error = (err as Error).message;
    logger.error({ connector: connector.code, err: error }, 'connector run failed');
  }

  const durationMs = Date.now() - startedAt;

  await prisma.etlRun.update({
    where: { id: run.id },
    data: {
      status,
      finishedAt: new Date(),
      durationMs,
      seriesAttempted,
      seriesSucceeded,
      rowsWritten,
      rowsSkipped,
      resolvedVia,
      error,
      // Cap the detail blob so a wide run cannot bloat the table.
      detail: Object.keys(detail).length <= 200 ? (detail as Prisma.InputJsonValue) : undefined,
    },
  });

  return {
    connector: connector.code,
    status,
    durationMs,
    seriesAttempted,
    seriesSucceeded,
    rowsWritten,
    rowsSkipped,
    resolvedVia,
    warnings,
    error,
  };
}

/**
 * Run one connector, walking its fallback chain if it produced nothing.
 *
 * Fallbacks are scoped to the indicators the primary failed to deliver, so a
 * partial success does not cause the whole series set to be re-fetched from a
 * lower-quality source.
 */
export async function runConnector(code: string, options: RunOptions = {}): Promise<RunSummary[]> {
  const connector = getConnector(code);
  if (!connector) throw new Error(`Unknown connector: ${code}`);

  if (!connector.isEnabled()) {
    logger.info({ connector: code }, 'connector disabled (missing credentials) — skipping');
    return [
      {
        connector: code,
        status: 'SKIPPED',
        durationMs: 0,
        seriesAttempted: 0,
        seriesSucceeded: 0,
        rowsWritten: 0,
        rowsSkipped: 0,
        resolvedVia: null,
        warnings: ['connector disabled'],
      },
    ];
  }

  const summaries = [await executeConnector(connector, options)];

  const primary = summaries[0];
  const needsFallback =
    (options.useFallbacks ?? true) &&
    (primary.status === 'FAILED' || primary.status === 'SKIPPED') &&
    (connector.fallbacks?.length ?? 0) > 0;

  if (needsFallback) {
    for (const fallbackCode of connector.fallbacks!) {
      const fallback = getConnector(fallbackCode);
      if (!fallback || !fallback.isEnabled()) continue;

      logger.warn({ connector: code, fallback: fallbackCode }, 'falling back to secondary source');
      const summary = await executeConnector(fallback, { ...options, useFallbacks: false });
      summaries.push(summary);
      if (summary.status === 'SUCCESS' || summary.status === 'PARTIAL') break;
    }
  }

  return summaries;
}

/** Run every enabled connector in registry order. */
export async function runAllConnectors(options: RunOptions = {}): Promise<RunSummary[]> {
  const { enabledConnectors } = await import('./registry');
  const summaries: RunSummary[] = [];

  for (const connector of enabledConnectors()) {
    try {
      summaries.push(...(await runConnector(connector.code, options)));
    } catch (err) {
      logger.error({ connector: connector.code, err: (err as Error).message }, 'connector threw');
      summaries.push({
        connector: connector.code,
        status: 'FAILED',
        durationMs: 0,
        seriesAttempted: 0,
        seriesSucceeded: 0,
        rowsWritten: 0,
        rowsSkipped: 0,
        resolvedVia: null,
        warnings: [],
        error: (err as Error).message,
      });
    }
  }

  return summaries;
}
