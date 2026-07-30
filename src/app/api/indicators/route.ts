import type { Prisma } from '@prisma/client';
import { z } from 'zod';

import { cached, TTL } from '@/lib/cache';
import { prisma } from '@/lib/db';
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
      const where: Prisma.IndicatorWhereInput = {};
      if (query.category) where.category = query.category as Prisma.IndicatorWhereInput['category'];
      if (query.key) where.isKeyIndicator = query.key === 'true';
      if (query.q) {
        where.OR = [
          { name: { contains: query.q, mode: 'insensitive' } },
          { shortName: { contains: query.q, mode: 'insensitive' } },
          { code: { contains: query.q.toUpperCase() } },
          { subCategory: { contains: query.q, mode: 'insensitive' } },
        ];
      }

      const indicators = await prisma.indicator.findMany({
        where,
        orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
        take: query.limit,
        select: {
          code: true,
          name: true,
          shortName: true,
          category: true,
          subCategory: true,
          unit: true,
          frequency: true,
          isKeyIndicator: true,
          lastObservedAt: true,
          source: { select: { shortName: true, tier: true } },
        },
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
