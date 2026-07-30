import { z } from 'zod';

import { errorResponse, json, parseQuery } from '@/server/api-helpers';
import { getRecentEvents, getUpcomingEvents } from '@/server/services/calendar';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(40),
  region: z.string().max(8).optional(),
  days: z.coerce.number().int().min(1).max(365).optional(),
  includePast: z.enum(['true', 'false']).default('false'),
});

/** Upcoming releases, optionally with the recently released tail. */
export async function GET(request: Request) {
  try {
    const query = parseQuery(request, querySchema);

    const [upcoming, recent] = await Promise.all([
      getUpcomingEvents({ limit: query.limit, region: query.region, days: query.days }),
      query.includePast === 'true' ? getRecentEvents(20) : Promise.resolve([]),
    ]);

    return json({ upcoming, recent }, { maxAge: 120, swr: 600 });
  } catch (err) {
    return errorResponse(err, 'GET /api/calendar');
  }
}
