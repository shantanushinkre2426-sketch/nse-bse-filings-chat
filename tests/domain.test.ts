import { describe, expect, it } from 'vitest';

import { BASELINE_BY_CODE, BASELINE_SERIES, expandBaseline } from '@/data/baseline';
import { generateReleases, RECURRING_RELEASES } from '@/data/calendar';
import { INDICATORS, INDICATOR_BY_CODE } from '@/data/indicators';
import { SECTIONS, codesForSection } from '@/lib/sections';
import { SOURCE_BY_CODE } from '@/data/sources';
import type { SeriesStats } from '@/lib/analytics';
import { evaluateStatus, worstStatus } from '@/server/services/indicator-status';
import { evaluateCondition } from '@/server/services/alerts';
import { classify, fingerprint } from '@/server/services/news';
import { parseOgdDate } from '@/server/etl/connectors/india-official';
import { normalisePoints } from '@/server/etl/types';

/** Minimal stats object for status tests. */
function stats(overrides: Partial<SeriesStats> = {}): SeriesStats {
  return {
    latest: 5, latestDate: '2026-06-30', previous: 4, previousDate: '2026-05-31',
    change: 1, changePercent: 25, yoyChange: null, yoyPercent: null,
    high52: 6, low52: 3, percentile: 60, zScore: 0.4,
    mean: 4.5, stdev: 1.2, observations: 36, direction: 'up',
    ...overrides,
  };
}

describe('indicator catalogue integrity', () => {
  it('has unique codes', () => {
    const codes = INDICATORS.map((i) => i.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('references only sources that exist', () => {
    for (const indicator of INDICATORS) {
      expect(SOURCE_BY_CODE.has(indicator.sourceCode), `${indicator.code} → ${indicator.sourceCode}`).toBe(true);
    }
  });

  it('declares both thresholds or neither, so the traffic light is well defined', () => {
    for (const indicator of INDICATORS) {
      const hasGreen = indicator.thresholdGreen !== undefined;
      const hasAmber = indicator.thresholdAmber !== undefined;
      expect(hasGreen, `${indicator.code}`).toBe(hasAmber);
    }
  });

  it('marks exactly the executive board as key indicators', () => {
    const key = INDICATORS.filter((i) => i.isKeyIndicator);
    expect(key.length).toBeGreaterThanOrEqual(15);
    expect(key.length).toBeLessThanOrEqual(20);
    // Display order must be unique so the grid is deterministic.
    const orders = key.map((i) => i.displayOrder);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it('only routes to connectors that are registered', () => {
    const known = new Set([
      'baseline', 'derived', 'world-bank', 'fred', 'yahoo-finance',
      'stooq', 'alpha-vantage', 'nse', 'rbi-dbie', 'data-gov-in',
    ]);
    for (const indicator of INDICATORS) {
      if (indicator.connector) {
        expect(known.has(indicator.connector), `${indicator.code} → ${indicator.connector}`).toBe(true);
      }
      for (const fallback of indicator.fallbackRefs ?? []) {
        expect(known.has(fallback), `${indicator.code} fallback ${fallback}`).toBe(true);
      }
    }
  });
});

describe('section registry', () => {
  it('references only catalogued indicators', () => {
    for (const section of SECTIONS) {
      for (const code of codesForSection(section)) {
        expect(INDICATOR_BY_CODE.has(code), `${section.key} → ${code}`).toBe(true);
      }
    }
  });

  it('has unique slugs and keys', () => {
    expect(new Set(SECTIONS.map((s) => s.slug)).size).toBe(SECTIONS.length);
    expect(new Set(SECTIONS.map((s) => s.key)).size).toBe(SECTIONS.length);
  });

  it('gives every data section at least one group', () => {
    for (const section of SECTIONS.filter((s) => s.key !== 'executive')) {
      expect(section.groups.length, section.key).toBeGreaterThan(0);
    }
  });
});

describe('baseline dataset', () => {
  it('only defines series that exist in the catalogue', () => {
    for (const series of BASELINE_SERIES) {
      expect(INDICATOR_BY_CODE.has(series.code), series.code).toBe(true);
    }
  });

  it('expands explicit values onto the right period grid', () => {
    const cpi = BASELINE_BY_CODE.get('IN.CPI.HEADLINE.YOY')!;
    const points = expandBaseline(cpi);
    expect(points.length).toBe(cpi.values!.length);
    expect(points[0].date).toBe('2021-01-31');
    // Monthly period-end: every date is the last day of its month.
    for (const point of points) {
      const next = new Date(new Date(point.date).getTime() + 86_400_000);
      expect(next.getUTCDate()).toBe(1);
    }
  });

  it('generates a deterministic tail from the same seed', () => {
    const spec = BASELINE_BY_CODE.get('IN.NIFTY50')!;
    const first = expandBaseline(spec);
    const second = expandBaseline(spec);
    expect(first).toEqual(second);
    expect(first.length).toBe(spec.shape!.periods);
  });

  it('keeps generated series inside their declared bounds', () => {
    const vix = BASELINE_BY_CODE.get('IN.INDIAVIX')!;
    for (const point of expandBaseline(vix)) {
      expect(point.value).toBeGreaterThanOrEqual(vix.shape!.min!);
      expect(point.value).toBeLessThanOrEqual(vix.shape!.max!);
    }
  });

  it('skips weekends for daily series', () => {
    for (const point of expandBaseline(BASELINE_BY_CODE.get('IN.USDINR')!)) {
      const day = new Date(point.date).getUTCDay();
      expect(day).not.toBe(0);
      expect(day).not.toBe(6);
    }
  });

  it('passes irregular policy-rate points through in order', () => {
    const repo = expandBaseline(BASELINE_BY_CODE.get('IN.REPO.RATE')!);
    for (let i = 1; i < repo.length; i += 1) {
      expect(repo[i].date >= repo[i - 1].date).toBe(true);
    }
  });
});

describe('traffic-light evaluation', () => {
  it('honours explicit thresholds for a lower-is-better series', () => {
    const opts = { polarity: 'LOWER_IS_BETTER' as const, thresholdGreen: 4, thresholdAmber: 6, decimals: 2 };
    expect(evaluateStatus(stats({ latest: 3.5 }), opts).status).toBe('green');
    expect(evaluateStatus(stats({ latest: 5.2 }), opts).status).toBe('amber');
    expect(evaluateStatus(stats({ latest: 7.1 }), opts).status).toBe('red');
  });

  it('honours explicit thresholds for a higher-is-better series', () => {
    const opts = { polarity: 'HIGHER_IS_BETTER' as const, thresholdGreen: 6.5, thresholdAmber: 5, decimals: 1 };
    expect(evaluateStatus(stats({ latest: 7 }), opts).status).toBe('green');
    expect(evaluateStatus(stats({ latest: 5.5 }), opts).status).toBe('amber');
    expect(evaluateStatus(stats({ latest: 4 }), opts).status).toBe('red');
  });

  it('falls back to the distribution when no thresholds are set', () => {
    const opts = { polarity: 'LOWER_IS_BETTER' as const, thresholdGreen: null, thresholdAmber: null, decimals: 2 };
    expect(evaluateStatus(stats({ zScore: 2.4 }), opts).status).toBe('red');
    expect(evaluateStatus(stats({ zScore: 1.3 }), opts).status).toBe('amber');
    expect(evaluateStatus(stats({ zScore: -1.5 }), opts).status).toBe('green');
  });

  it('stays grey when there is no basis for a judgement', () => {
    const neutral = { polarity: 'NEUTRAL' as const, thresholdGreen: null, thresholdAmber: null, decimals: 2 };
    expect(evaluateStatus(stats(), neutral).status).toBe('grey');
    expect(evaluateStatus(stats({ latest: null }), neutral).status).toBe('grey');

    const thin = { polarity: 'LOWER_IS_BETTER' as const, thresholdGreen: null, thresholdAmber: null, decimals: 2 };
    expect(evaluateStatus(stats({ observations: 4 }), thin).status).toBe('grey');
  });

  it('propagates the worst status across a pillar', () => {
    expect(worstStatus(['green', 'amber', 'green'])).toBe('amber');
    expect(worstStatus(['green', 'red', 'amber'])).toBe('red');
    expect(worstStatus(['grey', 'grey'])).toBe('grey');
  });
});

describe('alert conditions', () => {
  it('separates level breaches from transitions', () => {
    // ABOVE fires while the level holds; CROSSES_ABOVE only on the transition.
    expect(evaluateCondition('ABOVE', 6, 6.5, 6.2)).toBe(true);
    expect(evaluateCondition('CROSSES_ABOVE', 6, 6.5, 6.2)).toBe(false);
    expect(evaluateCondition('CROSSES_ABOVE', 6, 6.5, 5.8)).toBe(true);
  });

  it('handles the downside operators symmetrically', () => {
    expect(evaluateCondition('BELOW', 650, 640, 660)).toBe(true);
    expect(evaluateCondition('CROSSES_BELOW', 650, 640, 660)).toBe(true);
    expect(evaluateCondition('CROSSES_BELOW', 650, 640, 645)).toBe(false);
  });

  it('computes percentage moves against the previous observation', () => {
    expect(evaluateCondition('CHANGE_UP_PCT', 10, 110, 100)).toBe(true);
    expect(evaluateCondition('CHANGE_UP_PCT', 10, 105, 100)).toBe(false);
    expect(evaluateCondition('CHANGE_DOWN_PCT', 10, 88, 100)).toBe(true);
  });

  it('never divides by zero or fires without a comparator', () => {
    expect(evaluateCondition('CHANGE_UP_PCT', 10, 5, 0)).toBe(false);
    expect(evaluateCondition('CHANGE_UP_PCT', 10, 5, null)).toBe(false);
    expect(evaluateCondition('CROSSES_ABOVE', 6, 7, null)).toBe(false);
  });
});

describe('news classification', () => {
  it('routes policy stories to the policy desk', () => {
    const result = classify('RBI holds repo rate at 5.25% as MPC turns neutral');
    expect(result.category).toBe('POLICY');
    expect(result.indicators).toContain('IN.REPO.RATE');
  });

  it('routes market stories to the markets desk', () => {
    expect(classify('Sensex closes 400 points higher on FII buying').category).toBe('MARKETS');
  });

  it('routes overseas stories to the global desk', () => {
    expect(classify('Fed signals one more cut as US labour market cools').category).toBe('GLOBAL');
  });

  it('defaults to the economy desk rather than dropping the story', () => {
    expect(classify('Something entirely unclassifiable happened today').category).toBe('ECONOMY');
  });

  it('fingerprints ignoring query strings and trailing slashes', () => {
    const a = fingerprint('https://example.com/story/?utm_source=x', 'Headline');
    const b = fingerprint('https://example.com/story', 'Headline');
    expect(a).toBe(b);
    expect(a).not.toBe(fingerprint('https://example.com/other', 'Headline'));
  });
});

describe('ETL helpers', () => {
  it('sorts, de-duplicates and drops non-finite points', () => {
    const result = normalisePoints([
      { date: '2026-02-28', value: 2 },
      { date: '2026-01-31', value: 1 },
      { date: '2026-02-28', value: 3 }, // later write wins
      { date: '2026-03-31', value: NaN },
      { date: 'not-a-date', value: 9 },
    ]);
    expect(result.map((p) => p.date)).toEqual(['2026-01-31', '2026-02-28']);
    expect(result[1].value).toBe(3);
  });

  it('parses the period labels used by open-government datasets', () => {
    expect(parseOgdDate('June 2026', 'month-year')).toBe('2026-06-30');
    expect(parseOgdDate('Feb 2024', 'month-year')).toBe('2024-02-29'); // leap year
    expect(parseOgdDate('2025-26', 'fiscal-year')).toBe('2026-03-31');
    expect(parseOgdDate('2026', 'year')).toBe('2026-12-31');
    expect(parseOgdDate('rubbish', 'month-year')).toBeNull();
  });
});

describe('calendar generation', () => {
  it('produces every recurring release across the window', () => {
    const events = generateReleases(new Date(Date.UTC(2026, 0, 1)), 3);
    expect(events.length).toBeGreaterThan(RECURRING_RELEASES.length);
    // Chronological.
    for (let i = 1; i < events.length; i += 1) {
      expect(events[i].scheduledAt.getTime()).toBeGreaterThanOrEqual(events[i - 1].scheduledAt.getTime());
    }
  });

  it('never schedules a release on a weekend', () => {
    for (const event of generateReleases(new Date(Date.UTC(2026, 0, 1)), 12)) {
      const day = event.scheduledAt.getUTCDay();
      expect(day).not.toBe(0);
      expect(day).not.toBe(6);
    }
  });

  it('restricts quarterly events to their declared months', () => {
    const events = generateReleases(new Date(Date.UTC(2026, 0, 1)), 12);
    const gdp = events.filter((e) => e.title === 'GDP / GVA Estimates');
    expect(gdp.length).toBe(4);
  });
});
