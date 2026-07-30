import { setTimeout as delay } from 'node:timers/promises';

import { isOffline } from '@/lib/env';
import { log } from '@/lib/logger';
import { retry } from '@/lib/utils';

/**
 * Outbound HTTP for data connectors.
 *
 * Everything an upstream provider can do to us is handled here rather than in
 * each connector: timeouts, retry with jitter, rate-limit backoff that respects
 * `Retry-After`, per-host request spacing, and a hard offline switch for CI and
 * air-gapped deployments.
 */

const logger = log('etl:http');

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string,
    readonly body?: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }

  /** 429 and 5xx are worth another attempt; 4xx generally is not. */
  get retryable(): boolean {
    return this.status === 429 || this.status === 408 || this.status >= 500;
  }
}

export class OfflineError extends Error {
  constructor(url: string) {
    super(`ETL_OFFLINE is set — refusing outbound request to ${url}`);
    this.name = 'OfflineError';
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  attempts?: number;
  headers?: Record<string, string>;
  /** Minimum gap between consecutive requests to the same host, in ms. */
  minIntervalMs?: number;
  searchParams?: Record<string, string | number | boolean | undefined>;
  method?: 'GET' | 'POST';
  body?: string;
}

/** Last request time per host, enforcing polite crawl rates. */
const lastRequestAt = new Map<string, number>();

/** Exchange and government endpoints reject requests without a browser-ish UA. */
const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'IndiaMacroTerminal/1.0 (+https://github.com/india-macro-terminal) Mozilla/5.0 (compatible)',
  Accept: 'application/json, text/csv, text/plain, */*',
  'Accept-Language': 'en-IN,en;q=0.9',
};

async function throttle(host: string, minIntervalMs: number): Promise<void> {
  if (minIntervalMs <= 0) return;
  const last = lastRequestAt.get(host) ?? 0;
  const wait = last + minIntervalMs - Date.now();
  if (wait > 0) await delay(wait);
  lastRequestAt.set(host, Date.now());
}

function buildUrl(url: string, params?: FetchOptions['searchParams']): string {
  if (!params) return url;
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) u.searchParams.set(k, String(v));
  }
  return u.toString();
}

async function once(url: string, options: FetchOptions): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000);
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: { ...DEFAULT_HEADERS, ...options.headers },
      body: options.body,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      // Honour the provider's own backoff instruction when it gives one.
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('retry-after'));
        if (Number.isFinite(retryAfter) && retryAfter > 0) {
          await delay(Math.min(retryAfter, 30) * 1000);
        }
      }
      const body = await response.text().catch(() => '');
      throw new HttpError(
        `${response.status} ${response.statusText} from ${new URL(url).host}`,
        response.status,
        url,
        body.slice(0, 500),
      );
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function request(url: string, options: FetchOptions = {}): Promise<Response> {
  if (isOffline()) throw new OfflineError(url);

  const full = buildUrl(url, options.searchParams);
  const host = new URL(full).host;
  await throttle(host, options.minIntervalMs ?? 250);

  return retry(() => once(full, { ...options, timeoutMs: options.timeoutMs }), {
    attempts: options.attempts ?? 3,
    baseDelayMs: 700,
    maxDelayMs: 12_000,
    shouldRetry: (err) => {
      if (err instanceof OfflineError) return false;
      if (err instanceof HttpError) return err.retryable;
      return true; // network-level failures and timeouts
    },
    onRetry: (err, attempt, delayMs) =>
      logger.warn(
        { host, attempt, delayMs, err: (err as Error).message },
        'retrying upstream request',
      ),
  });
}

export async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const response = await request(url, options);
  return (await response.json()) as T;
}

export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const response = await request(url, options);
  return response.text();
}

/**
 * Minimal CSV reader for the providers that only publish flat files
 * (Stooq, RBI bulletin extracts, data.gov.in exports). Handles quoted fields
 * and embedded commas; anything more exotic belongs in a Python collector.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
