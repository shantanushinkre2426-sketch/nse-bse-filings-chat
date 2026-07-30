import { z } from 'zod';

/**
 * Runtime configuration.
 *
 * Validation is lazy and non-fatal for optional integrations: the terminal must
 * start with nothing but a database so a developer can `docker compose up` and
 * get a working board. Missing API keys degrade individual connectors, they do
 * not take down the process.
 */

const booleanish = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const serverSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /**
   * Absent means demo mode: the terminal serves the bundled catalogue and
   * reference dataset from memory, so it deploys with zero configuration.
   */
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),

  NEXTAUTH_SECRET: z.string().min(1).default('development-only-secret-change-me'),
  NEXTAUTH_URL: z.string().optional(),

  // Data providers. All optional — see `src/server/etl/connectors` for the
  // degradation behaviour of each.
  FRED_API_KEY: z.string().optional(),
  ALPHA_VANTAGE_API_KEY: z.string().optional(),
  TRADING_ECONOMICS_KEY: z.string().optional(),
  DATA_GOV_IN_KEY: z.string().optional(),
  NEWS_API_KEY: z.string().optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-4-5'),
  OPENAI_API_KEY: z.string().optional(),

  /// Shared secret for /api/etl/* and /api/cron/* invocations.
  ETL_TRIGGER_SECRET: z.string().optional(),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  /// Disable all outbound HTTP in the ETL layer (CI, air-gapped demos).
  ETL_OFFLINE: booleanish,
  /// Force the in-memory dataset even when a database is configured.
  DEMO_MODE: booleanish,
  /// Seconds between client-side dashboard refetches.
  DASHBOARD_REFRESH_SECONDS: z.coerce.number().int().positive().default(60),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration — ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

/** Reset memoised env; used by tests that mutate `process.env`. */
export function resetEnvCache(): void {
  cached = null;
}

export const isProduction = () => env().NODE_ENV === 'production';
export const isTest = () => env().NODE_ENV === 'test';

/** True when the ETL layer must not touch the network. */
export function isOffline(): boolean {
  return env().ETL_OFFLINE === true;
}

/** Feature flags derived from which credentials are present. */
export function features() {
  const e = env();
  return {
    ai: Boolean(e.ANTHROPIC_API_KEY || e.OPENAI_API_KEY),
    fred: Boolean(e.FRED_API_KEY),
    alphaVantage: Boolean(e.ALPHA_VANTAGE_API_KEY),
    tradingEconomics: Boolean(e.TRADING_ECONOMICS_KEY),
    dataGovIn: Boolean(e.DATA_GOV_IN_KEY),
    news: Boolean(e.NEWS_API_KEY),
    redis: Boolean(e.REDIS_URL),
  } as const;
}
