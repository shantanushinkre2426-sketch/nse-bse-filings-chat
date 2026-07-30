import { prisma } from '@/lib/db';
import { alignSeries, type SeriesPoint } from '@/lib/analytics';

import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type RawPoint, type SeriesUpdate } from '../types';

/**
 * Derived series.
 *
 * A handful of the most-watched numbers on a macro desk are not published
 * anywhere — they are arithmetic on two other series. Computing them in the
 * ETL layer (rather than in the UI) means they get history, percentiles,
 * alerts, CSV export and correlation analysis for free, exactly like a
 * primary series.
 *
 * This connector runs last in the schedule so its inputs are already fresh.
 */

interface DerivedSpec {
  code: string;
  inputs: [string, string];
  /** Combine aligned observations of the two inputs. */
  combine: (a: number, b: number) => number;
  /**
   * Inputs published at different frequencies (a daily yield against a monthly
   * CPI print) are joined by carrying the slower series forward.
   */
  carryForwardSecond?: boolean;
}

const DERIVED: DerivedSpec[] = [
  {
    code: 'IN.CURVE.10Y2Y',
    inputs: ['IN.GSEC.10Y', 'IN.GSEC.2Y'],
    combine: (ten, two) => (ten - two) * 100, // → basis points
  },
  {
    code: 'IN.US.SPREAD.10Y',
    inputs: ['IN.GSEC.10Y', 'US.10Y'],
    combine: (india, us) => (india - us) * 100,
    carryForwardSecond: true,
  },
  {
    code: 'IN.REAL.REPO',
    inputs: ['IN.CPI.HEADLINE.YOY', 'IN.REPO.RATE'],
    // Anchored on the monthly CPI grid; the repo rate is carried forward from
    // its last effective date.
    combine: (cpi, repo) => repo - cpi,
    carryForwardSecond: true,
  },
  {
    code: 'IN.REAL.10Y',
    inputs: ['IN.CPI.HEADLINE.YOY', 'IN.GSEC.10Y'],
    combine: (cpi, yieldPct) => yieldPct - cpi,
    carryForwardSecond: true,
  },
  {
    code: 'IN.MCAP.GDP',
    inputs: ['IN.MARKET.CAP', 'IN.GDP.NOMINAL.INR'],
    combine: (mcap, gdp) => (gdp === 0 ? NaN : (mcap / gdp) * 100),
    carryForwardSecond: true,
  },
  {
    code: 'IN.RESERVE.IMPORT.COVER',
    inputs: ['IN.FOREX.RESERVES', 'IN.IMPORTS.MERCH'],
    combine: (reserves, monthlyImports) =>
      monthlyImports <= 0 ? NaN : reserves / monthlyImports,
    carryForwardSecond: true,
  },
];

/** Latest-vintage observations for a series, ascending by date. */
async function loadSeries(code: string): Promise<SeriesPoint[]> {
  const indicator = await prisma.indicator.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!indicator) return [];

  const rows = await prisma.observation.findMany({
    where: { indicatorId: indicator.id, isForecast: false },
    orderBy: [{ date: 'asc' }, { vintage: 'asc' }],
    select: { date: true, value: true },
  });

  // A later vintage for the same period supersedes the earlier one.
  const byDate = new Map<string, number>();
  for (const row of rows) byDate.set(row.date.toISOString().slice(0, 10), row.value);
  return Array.from(byDate.entries()).map(([date, value]) => ({ date, value }));
}

/** As-of join: for each date in `driver`, take the most recent `slow` value. */
function carryForwardJoin(
  driver: SeriesPoint[],
  slow: SeriesPoint[],
): { date: string; a: number; b: number }[] {
  if (slow.length === 0) return [];
  const out: { date: string; a: number; b: number }[] = [];
  let cursor = 0;
  for (const point of driver) {
    while (cursor + 1 < slow.length && slow[cursor + 1].date <= point.date) cursor += 1;
    if (slow[cursor].date > point.date) continue; // no slow observation yet
    out.push({ date: point.date, a: point.value, b: slow[cursor].value });
  }
  return out;
}

export const derivedConnector: Connector = {
  code: 'derived',
  name: 'Terminal-computed series',
  sourceCode: 'DERIVED',
  intervalMinutes: 30,
  offlineCapable: true,

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const spec of DERIVED) {
      if (ctx.only && !ctx.only.includes(spec.code)) continue;

      const [first, second] = await Promise.all([
        loadSeries(spec.inputs[0]),
        loadSeries(spec.inputs[1]),
      ]);

      if (first.length === 0 || second.length === 0) {
        warnings.push(`${spec.code}: inputs unavailable (${spec.inputs.join(', ')})`);
        continue;
      }

      const joined = spec.carryForwardSecond
        ? carryForwardJoin(first, second)
        : alignSeries(first, second);

      const points: RawPoint[] = joined
        .map((row) => ({ date: row.date, value: spec.combine(row.a, row.b) }))
        .filter((p) => Number.isFinite(p.value));

      const normalised = normalisePoints(points);
      if (normalised.length === 0) {
        warnings.push(`${spec.code}: no overlapping observations`);
        continue;
      }
      series.push({ indicatorCode: spec.code, points: normalised, resolvedVia: 'derived' });
    }

    return { series, warnings };
  },
};
