import { describe, expect, it } from 'vitest';

import {
  alignAcrossFrequencies,
  cagr,
  crossCorrelation,
  forecast,
  linearRegression,
  mean,
  median,
  pearson,
  percentileRank,
  quantile,
  rebase,
  resample,
  rollingMean,
  rollingVolatility,
  seasonality,
  stdev,
  summarise,
  yoy,
  zScore,
  type SeriesPoint,
} from '@/lib/analytics';

/** Monthly series helper: `n` points from Jan 2020, period-end dated. */
function monthly(values: number[], startYear = 2020): SeriesPoint[] {
  return values.map((value, i) => {
    const date = new Date(Date.UTC(startYear, i + 1, 0));
    return { date: date.toISOString().slice(0, 10), value };
  });
}

describe('descriptive statistics', () => {
  it('computes mean, median and sample standard deviation', () => {
    const values = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(mean(values)).toBe(5);
    expect(median(values)).toBe(4.5);
    // Sample (n-1) convention, not population.
    expect(stdev(values)).toBeCloseTo(2.138, 3);
    expect(stdev(values, false)).toBeCloseTo(2, 6);
  });

  it('returns NaN rather than throwing on degenerate input', () => {
    expect(Number.isNaN(mean([]))).toBe(true);
    expect(Number.isNaN(stdev([1]))).toBe(true);
    expect(Number.isNaN(median([]))).toBe(true);
  });

  it('interpolates quantiles', () => {
    const values = [1, 2, 3, 4];
    expect(quantile(values, 0)).toBe(1);
    expect(quantile(values, 1)).toBe(4);
    expect(quantile(values, 0.5)).toBe(2.5);
  });

  it('ranks a value against its own history', () => {
    const values = [1, 2, 3, 4, 5];
    expect(percentileRank(values, 5)).toBe(90); // top of range, half-credit for the tie
    expect(percentileRank(values, 3)).toBe(50);
    expect(percentileRank(values, 0)).toBe(0);
  });

  it('scores deviation from the mean', () => {
    expect(zScore([10, 10, 10], 10)).toBe(0); // zero dispersion must not divide by zero
    expect(zScore([1, 2, 3, 4, 5], 5)).toBeCloseTo(1.265, 3);
  });
});

describe('transforms', () => {
  it('computes year-on-year change at the right lag for the frequency', () => {
    // 13 monthly points: only the 13th has a prior-year comparator.
    const series = monthly([100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 110]);
    const result = yoy(series, 'MONTHLY');
    expect(result).toHaveLength(1);
    expect(result[0].value).toBeCloseTo(10, 6);
  });

  it('rebases to 100 at the first observation', () => {
    const result = rebase(monthly([50, 75, 100]));
    expect(result.map((p) => p.value)).toEqual([100, 150, 200]);
  });

  it('skips leading zeros when rebasing so the base is meaningful', () => {
    const result = rebase(monthly([0, 40, 80]));
    expect(result[1].value).toBe(100);
    expect(result[2].value).toBe(200);
  });

  it('computes a trailing rolling mean', () => {
    const result = rollingMean(monthly([1, 2, 3, 4, 5]), 3);
    expect(result).toHaveLength(3);
    expect(result.map((p) => p.value)).toEqual([2, 3, 4]);
  });

  it('annualises rolling volatility by the periods in a year', () => {
    const series = monthly([100, 105, 100, 105, 100, 105, 100, 105]);
    const result = rollingVolatility(series, 4, 'MONTHLY');
    expect(result.length).toBeGreaterThan(0);
    expect(result[result.length - 1].value).toBeGreaterThan(0);
  });

  it('computes CAGR between the endpoints', () => {
    const series: SeriesPoint[] = [
      { date: '2020-01-01', value: 100 },
      { date: '2025-01-01', value: 200 },
    ];
    // Doubling over five years is ~14.87% a year.
    expect(cagr(series)).toBeCloseTo(14.87, 1);
  });

  it('refuses CAGR on non-positive endpoints', () => {
    expect(
      Number.isNaN(cagr([{ date: '2020-01-01', value: -1 }, { date: '2021-01-01', value: 5 }])),
    ).toBe(true);
  });
});

describe('resampling and alignment', () => {
  it('takes the last observation in each bucket when downsampling', () => {
    const daily: SeriesPoint[] = [
      { date: '2024-01-05', value: 1 },
      { date: '2024-01-31', value: 2 },
      { date: '2024-02-15', value: 3 },
      { date: '2024-02-29', value: 4 },
    ];
    const result = resample(daily, 'MONTHLY');
    expect(result.map((p) => p.value)).toEqual([2, 4]);
  });

  it('joins a daily and a monthly series on the monthly grid', () => {
    // The core defect this guards: exact-date matching would find nothing,
    // because month-end dates rarely fall on a business day.
    const daily: SeriesPoint[] = [
      { date: '2024-01-30', value: 7.1 },
      { date: '2024-02-29', value: 7.2 },
      { date: '2024-03-28', value: 7.3 },
    ];
    const monthlySeries = monthly([5.1, 5.2, 5.3], 2024);

    const joined = alignAcrossFrequencies(daily, 'DAILY', monthlySeries, 'MONTHLY');
    expect(joined).toHaveLength(3);
    expect(joined[0].a).toBeCloseTo(7.1);
    expect(joined[0].b).toBeCloseTo(5.1);
  });
});

describe('bivariate analysis', () => {
  it('finds perfect correlation on a linear relationship', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 10);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 10);
  });

  it('recovers the slope and intercept of a known line', () => {
    const xs = [1, 2, 3, 4, 5];
    const ys = xs.map((x) => 3 * x + 2);
    const result = linearRegression(xs, ys);
    expect(result.slope).toBeCloseTo(3, 8);
    expect(result.intercept).toBeCloseTo(2, 8);
    expect(result.r2).toBeCloseTo(1, 8);
    expect(result.n).toBe(5);
  });

  it('detects a known lead in the cross-correlation profile', () => {
    // `leader` is `follower` shifted forward by two months.
    const base = [1, 3, 2, 5, 4, 7, 6, 9, 8, 11, 10, 13, 12, 15, 14, 17];
    const leader = monthly(base, 2020);
    const follower = monthly([0, 0, ...base.slice(0, -2)], 2020);

    const profile = crossCorrelation(leader, follower, 4, 'MONTHLY', 'MONTHLY');
    const best = profile.reduce((a, b) => (Math.abs(b.correlation) > Math.abs(a.correlation) ? b : a));
    // Convention: r(lag) = corr(a[t], b[t + lag]), so a leading by two shows at +2.
    expect(best.lag).toBe(2);
    expect(best.correlation).toBeGreaterThan(0.9);
  });
});

describe('seasonality', () => {
  it('recovers an injected monthly pattern', () => {
    // Flat trend of 100 with a +10 bump every June.
    const values = Array.from({ length: 48 }, (_, i) => 100 + (i % 12 === 5 ? 10 : 0));
    const factors = seasonality(monthly(values, 2019), 'MONTHLY');

    expect(factors).toHaveLength(12);
    const june = factors.find((f) => f.label === 'Jun')!;
    const march = factors.find((f) => f.label === 'Mar')!;
    expect(june.factor).toBeGreaterThan(march.factor);
    expect(june.factor).toBeGreaterThan(5);
  });

  it('returns nothing without two full years of history', () => {
    expect(seasonality(monthly([1, 2, 3]), 'MONTHLY')).toEqual([]);
  });
});

describe('forecast', () => {
  it('projects a rising trend forward on the period-end grid', () => {
    const series = monthly(Array.from({ length: 24 }, (_, i) => 100 + i * 2), 2024);
    const projection = forecast(series, 6, 'MONTHLY');

    expect(projection).toHaveLength(6);
    expect(projection[0].value).toBeGreaterThan(series[series.length - 1].value);

    // Every projected date must be the last day of its month.
    for (const point of projection) {
      const d = new Date(point.date);
      const nextDay = new Date(d.getTime() + 86_400_000);
      expect(nextDay.getUTCDate()).toBe(1);
    }
  });

  it('widens the interval with the horizon', () => {
    const series = monthly(
      Array.from({ length: 24 }, (_, i) => 100 + i * 2 + (i % 3) * 1.5),
      2024,
    );
    const projection = forecast(series, 6, 'MONTHLY');
    const first = projection[0].upper - projection[0].lower;
    const last = projection[5].upper - projection[5].lower;
    expect(last).toBeGreaterThan(first);
  });

  it('declines to project without enough history', () => {
    expect(forecast(monthly([1, 2]), 4, 'MONTHLY')).toEqual([]);
  });
});

describe('summarise', () => {
  it('produces the full card statistics block', () => {
    const series = monthly(
      [4.0, 4.2, 4.5, 5.0, 5.2, 5.1, 4.8, 4.6, 4.4, 4.3, 4.1, 4.0, 3.8],
      2024,
    );
    const stats = summarise(series, 'MONTHLY');

    expect(stats.latest).toBe(3.8);
    expect(stats.previous).toBe(4.0);
    expect(stats.change).toBeCloseTo(-0.2, 10);
    expect(stats.direction).toBe('down');
    expect(stats.observations).toBe(13);
    // Thirteen monthly points: the 13th has a year-ago comparator.
    expect(stats.yoyChange).toBeCloseTo(-0.2, 10);
    expect(stats.percentile).toBeGreaterThanOrEqual(0);
    expect(stats.percentile).toBeLessThanOrEqual(100);
  });

  it('treats an empty series as unknown rather than zero', () => {
    const stats = summarise([], 'MONTHLY');
    expect(stats.latest).toBeNull();
    expect(stats.direction).toBe('flat');
    expect(stats.observations).toBe(0);
  });

  it('excludes forecast points from the observed statistics', () => {
    const series: SeriesPoint[] = [
      ...monthly([1, 2, 3], 2024),
      { date: '2024-04-30', value: 99, isForecast: true },
    ];
    const stats = summarise(series, 'MONTHLY');
    expect(stats.latest).toBe(3);
    expect(stats.observations).toBe(3);
  });
});
