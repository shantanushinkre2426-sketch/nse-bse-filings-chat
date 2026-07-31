import { prisma } from '@/lib/db';
import { log } from '@/lib/logger';
import { evaluateAlerts } from '@/server/services/alerts';
import { enabledConnectors } from '@/server/etl/registry';
import { runConnector } from '@/server/etl/pipeline';
import { isDemoMode } from '@/server/data-source';
import { assertTriggerAuthorised, errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';
// 60s is the ceiling on Vercel's Hobby plan. Raise it here and in
// vercel.json together if you deploy on a plan that allows more.
export const maxDuration = 60;

const logger = log('cron:refresh');

/**
 * Scheduled refresh, invoked by Vercel Cron (see `vercel.json`) or any external
 * scheduler.
 *
 * Only connectors whose interval has elapsed since their last successful run
 * are executed, so a five-minute cron does not hammer a daily source. Alerts
 * are evaluated afterwards, against the data that just landed.
 */
export async function GET(request: Request) {
  try {
    assertTriggerAuthorised(request);

    // Demo mode has nowhere to write; the bundled dataset is already loaded.
    if (isDemoMode()) {
      return json({ skipped: true, reason: 'demo mode — no database configured' });
    }

    const now = Date.now();
    const due: string[] = [];

    for (const connector of enabledConnectors()) {
      const last = await prisma.etlRun.findFirst({
        where: { connector: connector.code, status: { in: ['SUCCESS', 'PARTIAL'] } },
        orderBy: { startedAt: 'desc' },
        select: { startedAt: true },
      });
      const elapsedMinutes = last ? (now - last.startedAt.getTime()) / 60_000 : Infinity;
      if (elapsedMinutes >= connector.intervalMinutes) due.push(connector.code);
    }

    logger.info({ due }, 'cron cycle starting');

    const summaries = [];
    for (const code of due) {
      summaries.push(...(await runConnector(code)));
    }

    const alerts = await evaluateAlerts();

    return json({
      due,
      rowsWritten: summaries.reduce((acc, s) => acc + s.rowsWritten, 0),
      summaries,
      alertsTriggered: alerts.length,
    });
  } catch (err) {
    return errorResponse(err, 'GET /api/cron/refresh');
  }
}
