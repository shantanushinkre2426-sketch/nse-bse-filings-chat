import { z } from 'zod';

import { requireSession } from '@/lib/auth';
import { isDemoMode } from '@/server/data-source';
import { createAlert, listAlertEvents, listAlerts } from '@/server/services/alerts';
import { errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  indicatorCode: z.string().min(1),
  name: z.string().min(1).max(120),
  operator: z.enum([
    'ABOVE', 'BELOW', 'CROSSES_ABOVE', 'CROSSES_BELOW',
    'CHANGE_UP_PCT', 'CHANGE_DOWN_PCT', 'ANY_CHANGE',
  ]),
  threshold: z.number().finite(),
  lookback: z.number().int().min(1).max(52).default(1),
  cooldownMinutes: z.number().int().min(5).max(10_080).default(720),
});

/** The signed-in user's alerts, plus their recent trigger history. */
export async function GET() {
  try {
    const session = await requireSession();
    // Alerts are evaluated by the ETL worker against stored history; without a
    // database there is nowhere to record them and nothing to evaluate.
    if (isDemoMode()) return json({ alerts: [], events: [], demo: true });
    const [alerts, events] = await Promise.all([
      listAlerts(session.user.id),
      listAlertEvents(session.user.id, 50),
    ]);
    return json({ alerts, events });
  } catch (err) {
    return errorResponse(err, 'GET /api/alerts');
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    if (isDemoMode()) return json({ error: 'Alerts need a database' }, { status: 501 });
    const body = createSchema.parse(await request.json());
    const alert = await createAlert({ userId: session.user.id, ...body });
    return json(alert, { status: 201 });
  } catch (err) {
    return errorResponse(err, 'POST /api/alerts');
  }
}
