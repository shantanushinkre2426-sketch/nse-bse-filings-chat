import pino, { type Logger } from 'pino';

import { env } from './env';

/**
 * Structured logging. Pretty in development, NDJSON in production so the
 * container's stdout can be shipped straight to a log aggregator.
 */

const globalForLogger = globalThis as unknown as { __logger?: Logger };

function build(): Logger {
  const e = env();
  const isDev = e.NODE_ENV === 'development';

  return pino({
    level: e.LOG_LEVEL,
    base: { service: 'india-macro-terminal' },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.apiKey',
        '*.password',
        '*.passwordHash',
        'ANTHROPIC_API_KEY',
        'FRED_API_KEY',
      ],
      censor: '[redacted]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    transport: isDev
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname,service' },
        }
      : undefined,
  });
}

export const logger: Logger = globalForLogger.__logger ?? build();

if (env().NODE_ENV !== 'production') globalForLogger.__logger = logger;

/** Child logger tagged with a subsystem name, e.g. `log('etl:world-bank')`. */
export function log(scope: string, bindings: Record<string, unknown> = {}): Logger {
  return logger.child({ scope, ...bindings });
}

/**
 * Flush buffered log records.
 *
 * The pretty transport runs on a worker thread; a one-shot process must give it
 * a moment to drain or the last few lines are lost when the process exits.
 */
export async function flushLogs(): Promise<void> {
  await new Promise<void>((resolve) => {
    logger.flush(() => resolve());
    // Never block shutdown on a wedged transport.
    setTimeout(resolve, 250).unref();
  });
}
