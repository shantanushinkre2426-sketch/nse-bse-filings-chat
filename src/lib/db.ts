import { PrismaClient } from '@prisma/client';

import { env } from './env';

/**
 * Prisma singleton. Next.js dev mode re-evaluates modules on every hot reload,
 * which would otherwise exhaust the Postgres connection pool.
 */

const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log:
      env().NODE_ENV === 'development'
        ? [{ emit: 'stdout', level: 'warn' }, { emit: 'stdout', level: 'error' }]
        : [{ emit: 'stdout', level: 'error' }],
  });

if (env().NODE_ENV !== 'production') globalForPrisma.__prisma = prisma;

/** Liveness probe used by /api/health and the ETL scheduler. */
export async function pingDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
