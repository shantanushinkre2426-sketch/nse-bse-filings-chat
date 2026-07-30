import { z } from 'zod';

import {
  alignAcrossFrequencies,
  crossCorrelation,
  linearRegression,
  pearson,
  type SeriesPoint,
} from '@/lib/analytics';
import { errorResponse, json, notFound, parseQuery } from '@/server/api-helpers';
import { getSeries, isRangeKey, type RangeKey } from '@/server/services/series';
import type { ComparisonResponse, ComparisonSide } from '@/types/api';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  a: z.string().min(1),
  b: z.string().min(1),
  range: z
    .string()
    .default('5Y')
    .refine(isRangeKey, 'invalid range')
    .transform((v) => v as RangeKey),
  transform: z.enum(['level', 'yoy', 'qoq', 'mom', 'index100', 'diff', 'log']).default('level'),
  maxLag: z.coerce.number().int().min(0).max(24).default(12),
});

/**
 * Two-series comparison: correlation, OLS regression of B on A, and a
 * lead–lag profile.
 *
 * The lead–lag scan is the analytically interesting part — it answers whether
 * one series *precedes* another (does the PMI lead the IIP, and by how long)
 * rather than merely moving with it.
 */
export async function GET(request: Request) {
  try {
    const query = parseQuery(request, querySchema);

    const [seriesA, seriesB] = await Promise.all([
      getSeries({ code: query.a, range: query.range, transform: query.transform }),
      getSeries({ code: query.b, range: query.range, transform: query.transform }),
    ]);

    if (!seriesA) return notFound(`Indicator "${query.a}"`);
    if (!seriesB) return notFound(`Indicator "${query.b}"`);

    // Clip both to the window they share. Plotting 2021–2026 CPI against a
    // 2024–2026 yield squeezes the overlap into a corner of the chart and
    // invites the eye to compare periods the statistics never saw.
    const overlapFrom = [seriesA.points[0]?.date, seriesB.points[0]?.date]
      .filter(Boolean)
      .sort()
      .pop();
    const overlapTo = [
      seriesA.points[seriesA.points.length - 1]?.date,
      seriesB.points[seriesB.points.length - 1]?.date,
    ]
      .filter(Boolean)
      .sort()
      .shift();

    const clip = (points: SeriesPoint[]): SeriesPoint[] =>
      overlapFrom && overlapTo
        ? points.filter((p) => p.date >= overlapFrom && p.date <= overlapTo)
        : points;

    // Local copies: `getSeries` may have returned a cached object.
    const pointsA = clip(seriesA.points);
    const pointsB = clip(seriesB.points);

    // Series published on different calendars are resampled to the coarser
    // frequency before any statistics are computed.
    const joined = alignAcrossFrequencies(
      pointsA,
      seriesA.meta.frequency,
      pointsB,
      seriesB.meta.frequency,
    );
    const xs = joined.map((p) => p.a);
    const ys = joined.map((p) => p.b);

    const correlation = joined.length >= 3 ? pearson(xs, ys) : null;
    const regression = joined.length >= 3 ? linearRegression(xs, ys) : null;
    const leadLag =
      query.maxLag > 0
        ? crossCorrelation(
            pointsA,
            pointsB,
            query.maxLag,
            seriesA.meta.frequency,
            seriesB.meta.frequency,
          )
        : [];

    const bestLag = leadLag.length
      ? leadLag.reduce((best, candidate) =>
          Math.abs(candidate.correlation) > Math.abs(best.correlation) ? candidate : best,
        )
      : null;

    const shape = (
      s: NonNullable<typeof seriesA>,
      points: SeriesPoint[],
    ): ComparisonSide => ({
      code: s.meta.code,
      shortName: s.meta.shortName,
      unitLabel: s.meta.unitLabel,
      frequency: s.meta.frequency,
      points,
    });

    const payload: ComparisonResponse = {
      a: shape(seriesA, pointsA),
      b: shape(seriesB, pointsB),
      correlation: correlation !== null && Number.isFinite(correlation) ? correlation : null,
      regression:
        regression && Number.isFinite(regression.slope)
          ? {
              slope: regression.slope,
              intercept: regression.intercept,
              r2: regression.r2,
              tStat: regression.tStat,
              n: regression.n,
            }
          : null,
      leadLag,
      bestLag,
    };

    return json(payload, { maxAge: 300, swr: 1_800 });
  } catch (err) {
    return errorResponse(err, 'GET /api/compare');
  }
}
