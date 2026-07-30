import { pingDatabase, prisma } from '@/lib/db';
import { features } from '@/lib/env';
import { isDemoMode } from '@/server/data-source';
import { json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

/**
 * Liveness and readiness probe.
 *
 * Returns 503 when the database is unreachable so a container orchestrator can
 * act on it; degraded connectors are reported but do not fail the check, since
 * the terminal still serves cached and reference data without them.
 */
export async function GET() {
  // In demo mode there is no database to probe, and its absence is the
  // configuration rather than a fault.
  const demo = isDemoMode();
  const dbUp = demo ? true : await pingDatabase();

  const lastRun = dbUp && !demo
    ? await prisma.etlRun.findFirst({
        orderBy: { startedAt: 'desc' },
        select: { connector: true, status: true, startedAt: true, finishedAt: true },
      })
    : null;

  const observationCount = dbUp && !demo ? await prisma.observation.count() : 0;

  return json(
    {
      status: dbUp ? 'ok' : 'degraded',
      mode: demo ? 'demo' : 'database',
      uptimeSeconds: Math.round(process.uptime()),
      database: demo ? 'not configured (demo mode)' : dbUp ? 'up' : 'down',
      observations: observationCount,
      lastEtlRun: lastRun,
      features: features(),
      timestamp: new Date().toISOString(),
    },
    { status: dbUp ? 200 : 503 },
  );
}
