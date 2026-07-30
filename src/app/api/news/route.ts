import { z } from 'zod';

import { listNews, refreshNews } from '@/server/services/news';
import { assertTriggerAuthorised, errorResponse, json, parseQuery } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  category: z.enum(['MARKETS', 'ECONOMY', 'POLICY', 'GLOBAL', 'CORPORATE', 'BANKING']).optional(),
  indicator: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

export async function GET(request: Request) {
  try {
    const query = parseQuery(request, querySchema);
    const items = await listNews({
      category: query.category,
      indicatorCode: query.indicator,
      limit: query.limit,
    });
    return json({ items, count: items.length }, { maxAge: 120, swr: 600 });
  } catch (err) {
    return errorResponse(err, 'GET /api/news');
  }
}

/** Pull fresh headlines from the configured provider. */
export async function POST(request: Request) {
  try {
    assertTriggerAuthorised(request);
    return json(await refreshNews());
  } catch (err) {
    return errorResponse(err, 'POST /api/news');
  }
}
