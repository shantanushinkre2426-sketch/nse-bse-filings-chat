import Redis from 'ioredis';

import { env } from './env';
import { log } from './logger';

/**
 * Two-tier cache: Redis when configured, otherwise a bounded in-process LRU.
 *
 * The terminal is read-heavy and its hot payloads (dashboard board, series
 * windows) are expensive to assemble, so every read path goes through
 * `cached()`. The in-memory tier means a single-container deployment or a CI
 * run still gets caching semantics without standing up Redis.
 */

const logger = log('cache');

type Entry = { value: string; expiresAt: number };

class MemoryCache {
  private store = new Map<string, Entry>();

  constructor(private readonly maxEntries = 2000) {}

  get(key: string): string | null {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (hit.expiresAt < Date.now()) {
      this.store.delete(key);
      return null;
    }
    // Refresh recency for the LRU eviction order.
    this.store.delete(key);
    this.store.set(key, hit);
    return hit.value;
  }

  set(key: string, value: string, ttlSeconds: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next();
      if (!oldest.done) this.store.delete(oldest.value);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  del(prefix: string): number {
    let n = 0;
    for (const key of Array.from(this.store.keys())) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        n += 1;
      }
    }
    return n;
  }

  clear(): void {
    this.store.clear();
  }
}

const globalForCache = globalThis as unknown as {
  __redis?: Redis | null;
  __memCache?: MemoryCache;
};

const memory = globalForCache.__memCache ?? new MemoryCache();
globalForCache.__memCache = memory;

function redis(): Redis | null {
  if (globalForCache.__redis !== undefined) return globalForCache.__redis;

  const url = env().REDIS_URL;
  if (!url) {
    globalForCache.__redis = null;
    return null;
  }

  const client = new Redis(url, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    lazyConnect: false,
    retryStrategy: (times) => Math.min(times * 250, 5_000),
  });

  // A dead Redis must never surface as a 500 — fall through to memory instead.
  client.on('error', (err) => logger.warn({ err: err.message }, 'redis error, using memory tier'));

  globalForCache.__redis = client;
  return client;
}

const NAMESPACE = 'imt:v1';
const key = (k: string) => `${NAMESPACE}:${k}`;

export async function cacheGet<T>(k: string): Promise<T | null> {
  const full = key(k);
  const client = redis();
  if (client && client.status === 'ready') {
    try {
      const raw = await client.get(full);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch (err) {
      logger.warn({ err: (err as Error).message, key: k }, 'redis get failed');
    }
  }
  const local = memory.get(full);
  return local === null ? null : (JSON.parse(local) as T);
}

export async function cacheSet<T>(k: string, value: T, ttlSeconds: number): Promise<void> {
  const full = key(k);
  const raw = JSON.stringify(value);
  memory.set(full, raw, Math.min(ttlSeconds, 300));

  const client = redis();
  if (client && client.status === 'ready') {
    try {
      await client.set(full, raw, 'EX', ttlSeconds);
    } catch (err) {
      logger.warn({ err: (err as Error).message, key: k }, 'redis set failed');
    }
  }
}

/** Invalidate every key under a prefix, e.g. `series:IN.CPI`. */
export async function cacheInvalidate(prefix: string): Promise<void> {
  memory.del(key(prefix));
  const client = redis();
  if (!client || client.status !== 'ready') return;
  try {
    const stream = client.scanStream({ match: `${key(prefix)}*`, count: 200 });
    const batch: string[] = [];
    for await (const keys of stream as AsyncIterable<string[]>) batch.push(...keys);
    if (batch.length) await client.del(...batch);
  } catch (err) {
    logger.warn({ err: (err as Error).message, prefix }, 'redis invalidate failed');
  }
}

/**
 * Read-through cache. `loader` runs only on a miss; its rejection is not
 * cached, so a transient upstream failure does not poison the key.
 */
export async function cached<T>(
  k: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  const hit = await cacheGet<T>(k);
  if (hit !== null) return hit;
  const value = await loader();
  await cacheSet(k, value, ttlSeconds);
  return value;
}

/** TTLs tuned to each series' release cadence — see docs/ARCHITECTURE.md. */
export const TTL = {
  /** Intraday market quotes. */
  realtime: 30,
  /** Daily series (FX, yields, indices) once the market has closed. */
  daily: 300,
  /** Monthly/quarterly macro prints. */
  macro: 1_800,
  /** Reference data: indicator catalogue, sources. */
  reference: 3_600,
  /** Assembled dashboard payloads. */
  board: 45,
  /** AI output, which is expensive and does not change within a day. */
  ai: 21_600,
} as const;

/**
 * Release the Redis connection.
 *
 * Long-lived servers never call this, but one-shot processes (the ETL CLI, the
 * seed script, CI jobs) must: an open ioredis socket keeps the Node event loop
 * alive and the process would otherwise never exit.
 */
export async function closeCache(): Promise<void> {
  const client = globalForCache.__redis;
  if (client) {
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
    globalForCache.__redis = undefined;
  }
  memory.clear();
}

/** Test helper. */
export function __clearMemoryCache(): void {
  memory.clear();
}
