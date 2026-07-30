import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { __clearMemoryCache, cacheGet, cacheSet, cached, cacheInvalidate, TTL } from '@/lib/cache';
import { chunk, isoDate, mapLimit, parseIsoDate, retry, stableKey } from '@/lib/utils';

/**
 * Cache and utility behaviour.
 *
 * `REDIS_URL` is unset in the test environment, so these exercise the
 * in-process LRU tier — which is the tier that must work when Redis is absent
 * or dead.
 */

beforeEach(() => {
  __clearMemoryCache();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('cache', () => {
  it('round-trips a value', async () => {
    await cacheSet('unit:key', { value: 42 }, 60);
    expect(await cacheGet<{ value: number }>('unit:key')).toEqual({ value: 42 });
  });

  it('misses on an unknown key rather than throwing', async () => {
    expect(await cacheGet('unit:absent')).toBeNull();
  });

  it('expires entries once the TTL has elapsed', async () => {
    vi.useFakeTimers();
    await cacheSet('unit:ttl', 'value', 1);
    expect(await cacheGet('unit:ttl')).toBe('value');

    vi.advanceTimersByTime(1_500);
    expect(await cacheGet('unit:ttl')).toBeNull();
  });

  it('read-through calls the loader exactly once on a hit', async () => {
    const loader = vi.fn().mockResolvedValue('computed');

    expect(await cached('unit:rt', 60, loader)).toBe('computed');
    expect(await cached('unit:rt', 60, loader)).toBe('computed');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache a rejected loader, so a blip is not persisted', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('upstream down'))
      .mockResolvedValue('recovered');

    await expect(cached('unit:fail', 60, loader)).rejects.toThrow('upstream down');
    expect(await cached('unit:fail', 60, loader)).toBe('recovered');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidates by prefix without touching neighbours', async () => {
    await cacheSet('series:IN.CPI:a', 1, 60);
    await cacheSet('series:IN.CPI:b', 2, 60);
    await cacheSet('series:IN.GDP:a', 3, 60);

    await cacheInvalidate('series:IN.CPI');

    expect(await cacheGet('series:IN.CPI:a')).toBeNull();
    expect(await cacheGet('series:IN.CPI:b')).toBeNull();
    expect(await cacheGet('series:IN.GDP:a')).toBe(3);
  });

  it('declares TTLs ordered by how fast the data moves', () => {
    expect(TTL.realtime).toBeLessThan(TTL.daily);
    expect(TTL.daily).toBeLessThan(TTL.macro);
    expect(TTL.macro).toBeLessThan(TTL.ai);
  });
});

describe('utilities', () => {
  it('builds an order-insensitive cache key and drops empties', () => {
    expect(stableKey({ b: 2, a: 1 })).toBe(stableKey({ a: 1, b: 2 }));
    expect(stableKey({ a: 1, b: undefined, c: null, d: '' })).toBe('a=1');
    expect(stableKey({ codes: ['x', 'y'] })).toBe('codes=x|y');
  });

  it('chunks without losing or duplicating items', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });

  it('parses and formats dates in UTC', () => {
    expect(isoDate(new Date('2026-06-30T23:30:00.000Z'))).toBe('2026-06-30');
    expect(parseIsoDate('2026-06-30').getUTCHours()).toBe(0);
  });

  it('retries a transient failure and then succeeds', async () => {
    let attempts = 0;
    const result = await retry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error('transient');
        return 'ok';
      },
      { attempts: 4, baseDelayMs: 1 },
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(3);
  });

  it('gives up after the attempt budget and rethrows the last error', async () => {
    await expect(
      retry(async () => { throw new Error('permanent'); }, { attempts: 2, baseDelayMs: 1 }),
    ).rejects.toThrow('permanent');
  });

  it('honours shouldRetry so a 404 is not retried', async () => {
    let attempts = 0;
    await expect(
      retry(
        async () => {
          attempts += 1;
          throw Object.assign(new Error('not found'), { status: 404 });
        },
        {
          attempts: 5,
          baseDelayMs: 1,
          shouldRetry: (err) => (err as { status?: number }).status !== 404,
        },
      ),
    ).rejects.toThrow('not found');
    expect(attempts).toBe(1);
  });

  it('bounds parallelism while preserving input order', async () => {
    let inFlight = 0;
    let peak = 0;

    const results = await mapLimit([1, 2, 3, 4, 5, 6, 7, 8], 3, async (n) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 2));
      inFlight -= 1;
      return n * 2;
    });

    expect(results).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
    expect(peak).toBeLessThanOrEqual(3);
  });
});
