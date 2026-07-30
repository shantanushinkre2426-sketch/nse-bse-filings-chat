import { BASELINE_SERIES, expandBaseline } from '@/data/baseline';

import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type SeriesUpdate } from '../types';

/**
 * Bundled reference data.
 *
 * The terminal's floor: it needs no network, no credentials and no upstream
 * availability, so every panel renders on a cold install. It is also the last
 * entry in every fallback chain, which is why it must never fail.
 *
 * Observations it writes are tagged `resolvedVia: 'baseline'`; the UI reads
 * that tag and marks the card REFERENCE rather than presenting the number as a
 * live official print.
 */
export const baselineConnector: Connector = {
  code: 'baseline',
  name: 'Bundled reference dataset',
  sourceCode: 'DERIVED',
  // Static content: a nightly pass is enough to keep vintages tidy.
  intervalMinutes: 60 * 24,
  offlineCapable: true,

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const series: SeriesUpdate[] = [];
    const sinceIso = ctx.since?.toISOString().slice(0, 10);

    for (const entry of BASELINE_SERIES) {
      if (ctx.only && !ctx.only.includes(entry.code)) continue;

      const expanded = expandBaseline(entry);
      const points = normalisePoints(
        expanded
          .filter((p) => (sinceIso && !ctx.full ? p.date >= sinceIso : true))
          .map((p) => ({ date: p.date, value: p.value })),
      );
      if (points.length === 0) continue;

      series.push({ indicatorCode: entry.code, points, resolvedVia: 'baseline' });
    }

    ctx.logger.debug({ count: series.length }, 'baseline dataset expanded');
    return { series };
  },
};
