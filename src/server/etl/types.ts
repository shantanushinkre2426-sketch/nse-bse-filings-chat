import type { Logger } from 'pino';

/**
 * Connector contract.
 *
 * A connector knows how to obtain one or more series from a single upstream
 * provider and hand them back as canonical points. It never touches the
 * database — persistence, vintaging, cache invalidation and run bookkeeping all
 * live in `pipeline.ts`, so connectors stay trivially unit-testable.
 */

export interface RawPoint {
  /** `YYYY-MM-DD`, period-end convention. */
  date: string;
  value: number;
  isForecast?: boolean;
  isProvisional?: boolean;
}

export interface SeriesUpdate {
  /** Indicator `code` from the catalogue. */
  indicatorCode: string;
  points: RawPoint[];
  /** Publication date of this batch; defaults to today when omitted. */
  vintage?: string;
  /** Which upstream actually answered — recorded for the provenance chip. */
  resolvedVia?: string;
}

export interface ConnectorContext {
  logger: Logger;
  /** Only pull observations on or after this date. */
  since?: Date;
  /** Restrict the run to specific indicator codes (used by manual refresh). */
  only?: string[];
  /** Ignore caches and re-pull the full history. */
  full?: boolean;
}

export interface ConnectorResult {
  series: SeriesUpdate[];
  /** Non-fatal per-series problems; the run is marked PARTIAL when non-empty. */
  warnings?: string[];
}

export interface Connector {
  /** Stable machine name, e.g. `world-bank`. */
  code: string;
  name: string;
  /** `Source.code` this connector writes provenance for. */
  sourceCode: string;
  /**
   * How often the scheduler should run it. `intervalMinutes` is used by the
   * in-process worker; Vercel cron expressions live in `vercel.json`.
   */
  intervalMinutes: number;
  /** Skip the connector entirely when its credentials are absent. */
  requiresKey?: boolean;
  /** Connector codes to try, in order, if this one yields nothing. */
  fallbacks?: string[];
  /** True when the connector reads bundled data and needs no network. */
  offlineCapable?: boolean;

  isEnabled(): boolean;
  run(ctx: ConnectorContext): Promise<ConnectorResult>;
}

/** Discard NaNs, sort ascending, and de-duplicate on date (last write wins). */
export function normalisePoints(points: RawPoint[]): RawPoint[] {
  const byDate = new Map<string, RawPoint>();
  for (const p of points) {
    if (!Number.isFinite(p.value)) continue;
    const date = p.date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    byDate.set(date, { ...p, date });
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}
