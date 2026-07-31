import { z } from 'zod';

import { log } from '@/lib/logger';
import { runAllConnectors, runConnector } from '@/server/etl/pipeline';
import { isDemoMode } from '@/server/data-source';
import { assertTriggerAuthorised, errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';
// 60s is the ceiling on Vercel's Hobby plan. Raise it here and in
// vercel.json together if you deploy on a plan that allows more.
export const maxDuration = 60;

const bodySchema = z.object({
  connector: z.string().optional(),
  full: z.boolean().default(false),
  only: z.array(z.string()).optional(),
});

/**
 * Manual pipeline trigger.
 *
 * Guarded by `ETL_TRIGGER_SECRET`. Runs synchronously and returns the per-
 * connector summaries so an operator sees exactly what moved.
 */
export async function POST(request: Request) {
  try {
    assertTriggerAuthorised(request);

    if (isDemoMode()) {
      return json(
        { error: 'The ETL needs a database. Set DATABASE_URL to enable it.' },
        { status: 501 },
      );
    }

    const raw = await request.json().catch(() => ({}));
    const body = bodySchema.parse(raw);

    log('etl:trigger').info({ connector: body.connector ?? 'all', full: body.full }, 'manual ETL run');

    const summaries = body.connector
      ? await runConnector(body.connector, { full: body.full, only: body.only })
      : await runAllConnectors({ full: body.full, only: body.only });

    return json({
      ran: summaries.length,
      rowsWritten: summaries.reduce((acc, s) => acc + s.rowsWritten, 0),
      summaries,
    });
  } catch (err) {
    return errorResponse(err, 'POST /api/etl/run');
  }
}
