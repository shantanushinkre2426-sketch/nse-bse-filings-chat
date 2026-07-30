import 'dotenv/config';

import { prisma } from '@/lib/db';
import { log } from '@/lib/logger';
import { runConnector } from '@/server/etl/pipeline';
import { enabledConnectors } from '@/server/etl/registry';
import { getDailyBrief } from '@/server/services/ai';
import { evaluateAlerts } from '@/server/services/alerts';
import { refreshNews } from '@/server/services/news';

/**
 * Long-running ETL worker.
 *
 * The alternative to Vercel Cron for self-hosted deployments: one process that
 * ticks every minute, runs whichever connectors are due, evaluates alerts, and
 * regenerates the daily brief once a day.
 *
 * Due-ness is computed from the database rather than from in-memory timers, so
 * a restart does not re-run everything and two replicas do not double up on a
 * connector that has just completed.
 */

const logger = log('scheduler');

const TICK_MS = 60_000;
/** A connector claimed for longer than this is presumed dead. */
const STUCK_RUN_MINUTES = 30;

let shuttingDown = false;
let lastBriefDate: string | null = null;

async function isDue(code: string, intervalMinutes: number): Promise<boolean> {
  const lastRun = await prisma.etlRun.findFirst({
    where: { connector: code },
    orderBy: { startedAt: 'desc' },
    select: { startedAt: true, status: true },
  });
  if (!lastRun) return true;

  const elapsedMinutes = (Date.now() - lastRun.startedAt.getTime()) / 60_000;

  // Never start a second run while one is genuinely in flight.
  if (lastRun.status === 'RUNNING' && elapsedMinutes < STUCK_RUN_MINUTES) return false;

  // Back off after a failure rather than hammering a broken upstream: retry at
  // a quarter of the normal interval, floored at five minutes.
  if (lastRun.status === 'FAILED') {
    return elapsedMinutes >= Math.max(5, intervalMinutes / 4);
  }

  return elapsedMinutes >= intervalMinutes;
}

async function tick(): Promise<void> {
  const due: string[] = [];

  for (const connector of enabledConnectors()) {
    if (await isDue(connector.code, connector.intervalMinutes)) due.push(connector.code);
  }

  if (due.length > 0) {
    logger.info({ due }, 'running due connectors');
    for (const code of due) {
      if (shuttingDown) return;
      try {
        const summaries = await runConnector(code);
        for (const summary of summaries) {
          logger.info(
            {
              connector: summary.connector,
              status: summary.status,
              rows: summary.rowsWritten,
              ms: summary.durationMs,
            },
            'connector finished',
          );
        }
      } catch (err) {
        logger.error({ connector: code, err: (err as Error).message }, 'connector threw');
      }
    }

    const triggered = await evaluateAlerts();
    if (triggered.length) logger.info({ count: triggered.length }, 'alerts triggered');
  }

  // News on its own cadence; failures here must not stop the loop.
  try {
    const news = await refreshNews();
    if (news.stored > 0) logger.info(news, 'news ingested');
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'news refresh failed');
  }

  // Daily brief, once per UTC day, after the morning connectors have landed.
  const today = new Date().toISOString().slice(0, 10);
  if (lastBriefDate !== today && new Date().getUTCHours() >= 2) {
    try {
      await getDailyBrief(true);
      lastBriefDate = today;
      logger.info({ date: today }, 'daily brief generated');
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'daily brief generation failed');
    }
  }
}

async function main(): Promise<void> {
  logger.info(
    { connectors: enabledConnectors().map((c) => c.code), tickSeconds: TICK_MS / 1000 },
    'scheduler starting',
  );

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'shutting down');
    shuttingDown = true;
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  while (!shuttingDown) {
    const startedAt = Date.now();
    try {
      await tick();
    } catch (err) {
      logger.error({ err: (err as Error).message }, 'tick failed');
    }
    const remaining = TICK_MS - (Date.now() - startedAt);
    if (remaining > 0 && !shuttingDown) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  }

  await prisma.$disconnect();
  logger.info('scheduler stopped');
}

main().catch(async (err) => {
  logger.fatal({ err: (err as Error).message }, 'scheduler crashed');
  await prisma.$disconnect();
  process.exit(1);
});
