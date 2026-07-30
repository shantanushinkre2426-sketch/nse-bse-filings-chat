import { pingDatabase } from '@/lib/db';
import { features } from '@/lib/env';
import { prisma } from '@/lib/db';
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
  const dbUp = await pingDatabase();

  const lastRun = dbUp
    ? await prisma.etlRun.findFirst({
        orderBy: { startedAt: 'desc' },
        select: { connector: true, status: true, startedAt: true, finishedAt: true },
      })
    : null;

  const observationCount = dbUp ? await prisma.observation.count() : 0;

  return json(
    {
      status: dbUp ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      database: dbUp ? 'up' : 'down',
      observations: observationCount,
      lastEtlRun: lastRun,
      features: features(),
      timestamp: new Date().toISOString(),
    },
    { status: dbUp ? 200 : 503 },
  );
}
