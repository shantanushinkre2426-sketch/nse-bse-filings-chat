import { closeCache } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { flushLogs } from '@/lib/logger';

/**
 * Orderly shutdown for one-shot processes (the ETL CLI, the seed script, CI
 * jobs).
 *
 * Releases the database pool and the Redis socket, drains the log transport,
 * then terminates explicitly. The explicit exit matters: Pino's pretty
 * transport runs on a worker thread that can outlive the main task, and a cron
 * job or CI step that never returns is worse than one that fails loudly.
 */
export async function shutdown(code = 0): Promise<never> {
  try {
    await Promise.allSettled([prisma.$disconnect(), closeCache()]);
    await flushLogs();
  } finally {
    process.exit(code);
  }

  // Unreachable — present only to satisfy the `never` return type.
  throw new Error('unreachable');
}
