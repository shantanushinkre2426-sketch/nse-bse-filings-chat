import { NextResponse } from 'next/server';
import { ZodError, type TypeOf, type ZodTypeAny } from 'zod';

import { ForbiddenError, UnauthorizedError } from '@/lib/auth';
import { env } from '@/lib/env';
import { log } from '@/lib/logger';

/**
 * Route-handler plumbing shared by every endpoint: consistent error shapes,
 * cache headers matched to each payload's volatility, and query validation.
 */

const logger = log('api');

export function json<T>(
  data: T,
  init: { status?: number; maxAge?: number; swr?: number } = {},
): NextResponse {
  const response = NextResponse.json(data, { status: init.status ?? 200 });
  if (init.maxAge !== undefined) {
    // `stale-while-revalidate` keeps the terminal responsive during a refresh:
    // the browser paints the previous payload while the new one lands.
    response.headers.set(
      'Cache-Control',
      `public, max-age=0, s-maxage=${init.maxAge}, stale-while-revalidate=${init.swr ?? init.maxAge * 4}`,
    );
  } else {
    response.headers.set('Cache-Control', 'no-store');
  }
  return response;
}

export function errorResponse(error: unknown, context: string): NextResponse {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: 'Invalid request',
        detail: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      },
      { status: 400 },
    );
  }

  const message = error instanceof Error ? error.message : String(error);
  logger.error({ context, err: message }, 'unhandled route error');

  return NextResponse.json(
    {
      error: 'Internal error',
      // Stack-adjacent detail is useful in development and noise in production.
      detail: env().NODE_ENV === 'production' ? undefined : message,
    },
    { status: 500 },
  );
}

export function notFound(what: string): NextResponse {
  return NextResponse.json({ error: `${what} not found` }, { status: 404 });
}

/**
 * Parse and validate `URLSearchParams` against a Zod schema.
 *
 * Generic over the schema rather than its output type, so schemas that
 * transform (string → RangeKey) keep their narrowed result type at the
 * call site.
 */
export function parseQuery<S extends ZodTypeAny>(request: Request, schema: S): TypeOf<S> {
  const params = new URL(request.url).searchParams;
  const raw: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    raw[key] = all.length > 1 ? all : all[0];
  }
  return schema.parse(raw);
}

/**
 * Guard for pipeline-triggering endpoints.
 *
 * Accepts either the configured bearer secret or, when no secret is set, only
 * requests from a non-production environment — so a misconfigured deployment
 * fails closed rather than exposing the ETL trigger.
 */
export function assertTriggerAuthorised(request: Request): void {
  const secret = env().ETL_TRIGGER_SECRET;
  if (!secret) {
    if (env().NODE_ENV === 'production') {
      throw new ForbiddenError();
    }
    return;
  }

  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : request.headers.get('x-etl-secret');
  // Vercel Cron signs its own requests; accept those too.
  const isVercelCron = request.headers.get('x-vercel-cron') !== null;

  if (provided !== secret && !isVercelCron) throw new ForbiddenError();
}
