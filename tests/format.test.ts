import { describe, expect, it } from 'vitest';

import {
  countdown,
  fiscalQuarterLabel,
  fiscalYearLabel,
  formatBps,
  formatCompact,
  formatDate,
  formatDelta,
  formatNumber,
  formatPeriod,
  formatValue,
  relativeTime,
} from '@/lib/format';

describe('number formatting', () => {
  it('uses the Indian 2-2-3 digit grouping', () => {
    expect(formatNumber(123456, 0)).toBe('1,23,456');
    expect(formatNumber(10000000, 0)).toBe('1,00,00,000');
  });

  it('renders missing values as an em dash rather than zero or NaN', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber(undefined)).toBe('—');
    expect(formatNumber(NaN)).toBe('—');
    expect(formatNumber(Infinity)).toBe('—');
  });

  it('compacts to crore and lakh', () => {
    expect(formatCompact(15_000_000)).toBe('1.5Cr');
    expect(formatCompact(250_000)).toBe('2.5L');
    expect(formatCompact(4_500)).toBe('4.5K');
  });

  it('attaches the right prefix and suffix per unit', () => {
    expect(formatValue(6.5, 'PERCENT', 2)).toBe('6.50%');
    expect(formatValue(88.25, 'INR', 2)).toBe('₹88.25');
    expect(formatValue(712.4, 'USD_BILLION', 1)).toBe('$712.4bn');
    expect(formatValue(4.2, 'PERCENT_OF_GDP', 1)).toBe('4.2% of GDP');
    expect(formatValue(null, 'PERCENT', 2)).toBe('—');
  });

  it('signs deltas explicitly so direction reads at a glance', () => {
    expect(formatDelta(0.25, 2, '%')).toBe('+0.25%');
    expect(formatDelta(-0.25, 2, '%')).toBe('-0.25%');
    expect(formatDelta(0, 2, '%')).toBe('0.00%');
  });

  it('converts a percentage-point move to basis points', () => {
    expect(formatBps(0.25)).toBe('+25bp');
    expect(formatBps(-0.5)).toBe('-50bp');
    expect(formatBps(null)).toBe('—');
  });
});

describe('fiscal calendar', () => {
  it('labels the Indian fiscal year, which starts in April', () => {
    expect(fiscalYearLabel('2026-04-01')).toBe('FY27');
    expect(fiscalYearLabel('2026-03-31')).toBe('FY26');
    expect(fiscalYearLabel('2025-12-31')).toBe('FY26');
  });

  it('labels fiscal quarters with Q1 running April to June', () => {
    expect(fiscalQuarterLabel('2026-04-30')).toBe('Q1 FY27');
    expect(fiscalQuarterLabel('2026-06-30')).toBe('Q1 FY27');
    expect(fiscalQuarterLabel('2026-09-30')).toBe('Q2 FY27');
    expect(fiscalQuarterLabel('2026-03-31')).toBe('Q4 FY26');
  });

  it('formats a period according to the series frequency', () => {
    expect(formatPeriod('2026-06-30', 'MONTHLY')).toBe('Jun 2026');
    expect(formatPeriod('2026-06-30', 'QUARTERLY')).toBe('Q1 FY27');
    expect(formatPeriod('2026-03-31', 'ANNUAL')).toBe('FY26');
    expect(formatPeriod('2026-06-30', 'DAILY')).toBe('30 Jun 2026');
  });
});

describe('dates', () => {
  it('formats in UTC, not the host timezone', () => {
    expect(formatDate('2026-01-05T23:30:00.000Z')).toBe('05 Jan 2026');
  });

  it('describes elapsed time in the largest sensible unit', () => {
    const now = new Date('2026-06-30T12:00:00.000Z');
    expect(relativeTime('2026-06-30T11:59:30.000Z', now)).toBe('30s ago');
    expect(relativeTime('2026-06-30T11:00:00.000Z', now)).toBe('1h ago');
    expect(relativeTime('2026-06-25T12:00:00.000Z', now)).toBe('5d ago');
    expect(relativeTime('2025-06-30T12:00:00.000Z', now)).toBe('1y ago');
    expect(relativeTime(null, now)).toBe('—');
  });

  it('counts down to a scheduled release and stops at zero', () => {
    const now = new Date('2026-06-30T12:00:00.000Z');
    expect(countdown('2026-07-03T12:00:00.000Z', now)).toBe('3d 00h');
    expect(countdown('2026-06-30T13:30:15.000Z', now)).toBe('01:30:15');
    expect(countdown('2026-06-30T11:00:00.000Z', now)).toBe('Released');
  });
});
