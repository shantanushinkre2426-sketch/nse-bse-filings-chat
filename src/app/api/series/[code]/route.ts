import { z } from 'zod';

import { errorResponse, json, notFound, parseQuery } from '@/server/api-helpers';
import { getSeries, isRangeKey, type RangeKey } from '@/server/services/series';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  range: z
    .string()
    .default('5Y')
    .refine(isRangeKey, 'range must be one of 1M, 3M, 6M, 1Y, 2Y, 5Y, 10Y, MAX')
    .transform((v) => v as RangeKey),
  transform: z.enum(['level', 'yoy', 'qoq', 'mom', 'index100', 'diff', 'log']).default('level'),
  forecast: z.coerce.number().int().min(0).max(24).default(0),
  smooth: z.coerce.number().int().min(0).max(52).default(0),
});

/**
 * Historical series with an optional transform, smoothing and baseline
 * projection. This is the endpoint every chart in the terminal reads.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const query = parseQuery(request, querySchema);

    const series = await getSeries({
      code: decodeURIComponent(code),
      range: query.range,
      transform: query.transform,
      forecastHorizon: query.forecast,
      smooth: query.smooth,
    });

    if (!series) return notFound(`Indicator "${code}"`);

    // Daily market series justify a shorter edge TTL than quarterly macro.
    const maxAge = series.meta.frequency === 'DAILY' ? 60 : 600;
    return json(series, { maxAge, swr: maxAge * 6 });
  } catch (err) {
    return errorResponse(err, 'GET /api/series/[code]');
  }
}
