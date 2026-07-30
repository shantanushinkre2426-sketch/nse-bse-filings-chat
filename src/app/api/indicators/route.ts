import { z } from 'zod';

import { cached, TTL } from '@/lib/cache';
import { findCatalogue } from '@/server/data-source';
import { FREQUENCY_LABEL, UNIT_LABEL } from '@/lib/format';
import { stableKey } from '@/lib/utils';
import { errorResponse, json, parseQuery } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().optional(),
  key: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(300),
});

/**
 * Indicator catalogue.
 *
 * Backs the command palette, the analytics series pickers and the alert
 * builder, so it returns a lean row shape rather than full metadata.
 */
export async function GET(request: Request) {
  try {
    const query = parseQuery(request, querySchema);
    const cacheKey = `catalogue:${stableKey({ ...query })}`;

    const rows = await cached(cacheKey, TTL.reference, async () => {
      const indicators = await findCatalogue({
        q: query.q,
        category: query.category,
        keyOnly: query.key === undefined ? undefined : query.key === 'true',
        limit: query.limit,
      });

      return indicators.map((i) => ({
        code: i.code,
        name: i.name,
        shortName: i.shortName,
        category: i.category,
        subCategory: i.subCategory,
        unitLabel: UNIT_LABEL[i.unit],
        frequencyLabel: FREQUENCY_LABEL[i.frequency],
        isKeyIndicator: i.isKeyIndicator,
        lastObservedAt: i.lastObservedAt?.toISOString() ?? null,
        sourceShortName: i.source.shortName,
        sourceTier: i.source.tier,
      }));
    });

    return json({ indicators: rows, count: rows.length }, { maxAge: 300, swr: 1_800 });
  } catch (err) {
    return errorResponse(err, 'GET /api/indicators');
  }
}
