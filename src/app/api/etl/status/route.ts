import { prisma } from '@/lib/db';
import { CONNECTORS } from '@/server/etl/registry';
import { errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

/** Pipeline observability: last run per connector plus catalogue coverage. */
export async function GET() {
  try {
    const runs = await prisma.etlRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: 120,
      select: {
        connector: true,
        status: true,
        startedAt: true,
        finishedAt: true,
        durationMs: true,
        rowsWritten: true,
        seriesSucceeded: true,
        seriesAttempted: true,
        resolvedVia: true,
        error: true,
      },
    });

    // Most recent run per connector, in registry order.
    const latest = new Map<string, (typeof runs)[number]>();
    for (const run of runs) if (!latest.has(run.connector)) latest.set(run.connector, run);

    const connectors = CONNECTORS.map((c) => {
      const run = latest.get(c.code);
      return {
        code: c.code,
        name: c.name,
        sourceCode: c.sourceCode,
        intervalMinutes: c.intervalMinutes,
        enabled: c.isEnabled(),
        requiresKey: c.requiresKey ?? false,
        offlineCapable: c.offlineCapable ?? false,
        fallbacks: c.fallbacks ?? [],
        lastRun: run
          ? {
              status: run.status,
              startedAt: run.startedAt.toISOString(),
              finishedAt: run.finishedAt?.toISOString() ?? null,
              durationMs: run.durationMs,
              rowsWritten: run.rowsWritten,
              seriesSucceeded: run.seriesSucceeded,
              seriesAttempted: run.seriesAttempted,
              resolvedVia: run.resolvedVia,
              error: run.error,
            }
          : null,
      };
    });

    const [indicatorCount, observationCount, sourceCount] = await Promise.all([
      prisma.indicator.count(),
      prisma.observation.count(),
      prisma.source.count(),
    ]);

    return json(
      {
        connectors,
        history: runs.slice(0, 40).map((r) => ({
          connector: r.connector,
          status: r.status,
          startedAt: r.startedAt.toISOString(),
          finishedAt: r.finishedAt?.toISOString() ?? null,
          durationMs: r.durationMs,
          rowsWritten: r.rowsWritten,
          seriesSucceeded: r.seriesSucceeded,
          seriesAttempted: r.seriesAttempted,
          resolvedVia: r.resolvedVia,
          error: r.error,
        })),
        catalogue: { indicators: indicatorCount, observations: observationCount, sources: sourceCount },
      },
      { maxAge: 15, swr: 60 },
    );
  } catch (err) {
    return errorResponse(err, 'GET /api/etl/status');
  }
}
