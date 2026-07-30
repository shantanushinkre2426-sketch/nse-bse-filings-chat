import type { ReleaseImportance } from '@prisma/client';

/**
 * Economic calendar.
 *
 * Indian macro releases follow a highly regular monthly rhythm, so most events
 * are generated from recurrence rules rather than listed one by one. Fixed
 * events — MPC meetings, the Union Budget, FOMC dates — are enumerated because
 * they are set by committee, not by rule.
 */

export interface RecurringRelease {
  title: string;
  region: string;
  indicatorCode?: string;
  /** Day of the month the release normally lands on. */
  dayOfMonth: number;
  /** Publication time, IST, 24h. */
  timeIst: string;
  importance: ReleaseImportance;
  /** The release describes this many months back. */
  periodLagMonths: number;
  sourceName: string;
  sourceUrl?: string;
  /** Restrict to specific months (1-12); omit for every month. */
  months?: number[];
}

export const RECURRING_RELEASES: RecurringRelease[] = [
  {
    title: 'CPI Inflation',
    region: 'IN',
    indicatorCode: 'IN.CPI.HEADLINE.YOY',
    dayOfMonth: 12,
    timeIst: '16:00',
    importance: 'CRITICAL',
    periodLagMonths: 1,
    sourceName: 'MoSPI',
    sourceUrl: 'https://www.mospi.gov.in',
  },
  {
    title: 'Index of Industrial Production',
    region: 'IN',
    indicatorCode: 'IN.IIP.YOY',
    dayOfMonth: 12,
    timeIst: '16:00',
    importance: 'HIGH',
    periodLagMonths: 2,
    sourceName: 'MoSPI',
  },
  {
    title: 'Wholesale Price Index',
    region: 'IN',
    indicatorCode: 'IN.WPI.YOY',
    dayOfMonth: 14,
    timeIst: '12:00',
    importance: 'MEDIUM',
    periodLagMonths: 1,
    sourceName: 'Office of the Economic Adviser, DPIIT',
  },
  {
    title: 'GST Collection',
    region: 'IN',
    indicatorCode: 'IN.GST.COLLECTION',
    dayOfMonth: 1,
    timeIst: '12:00',
    importance: 'HIGH',
    periodLagMonths: 1,
    sourceName: 'Ministry of Finance / GSTN',
  },
  {
    title: 'Manufacturing PMI',
    region: 'IN',
    indicatorCode: 'IN.PMI.MANUFACTURING',
    dayOfMonth: 1,
    timeIst: '10:30',
    importance: 'HIGH',
    periodLagMonths: 1,
    sourceName: 'HSBC / S&P Global',
  },
  {
    title: 'Services PMI',
    region: 'IN',
    indicatorCode: 'IN.PMI.SERVICES',
    dayOfMonth: 3,
    timeIst: '10:30',
    importance: 'HIGH',
    periodLagMonths: 1,
    sourceName: 'HSBC / S&P Global',
  },
  {
    title: 'Merchandise Trade Data',
    region: 'IN',
    indicatorCode: 'IN.TRADE.BALANCE',
    dayOfMonth: 15,
    timeIst: '17:30',
    importance: 'HIGH',
    periodLagMonths: 1,
    sourceName: 'Ministry of Commerce & Industry',
  },
  {
    title: 'Eight Core Industries',
    region: 'IN',
    indicatorCode: 'IN.CORE.INDUSTRIES',
    dayOfMonth: 30,
    timeIst: '16:00',
    importance: 'MEDIUM',
    periodLagMonths: 2,
    sourceName: 'MoSPI',
  },
  {
    title: 'Monthly Accounts (CGA) — Fiscal Deficit',
    region: 'IN',
    indicatorCode: 'IN.FISCAL.DEFICIT.YTD.PCT',
    dayOfMonth: 30,
    timeIst: '17:00',
    importance: 'MEDIUM',
    periodLagMonths: 2,
    sourceName: 'Controller General of Accounts',
  },
  {
    title: 'Weekly Statistical Supplement — FX Reserves',
    region: 'IN',
    indicatorCode: 'IN.FOREX.RESERVES',
    dayOfMonth: 5,
    timeIst: '17:00',
    importance: 'MEDIUM',
    periodLagMonths: 0,
    sourceName: 'Reserve Bank of India',
  },
  {
    title: 'UPI Transaction Statistics',
    region: 'IN',
    indicatorCode: 'IN.UPI.VALUE',
    dayOfMonth: 2,
    timeIst: '12:00',
    importance: 'LOW',
    periodLagMonths: 1,
    sourceName: 'NPCI',
  },
  {
    title: 'GDP / GVA Estimates',
    region: 'IN',
    indicatorCode: 'IN.GDP.REAL.GROWTH',
    dayOfMonth: 28,
    timeIst: '17:30',
    importance: 'CRITICAL',
    periodLagMonths: 2,
    months: [2, 5, 8, 11],
    sourceName: 'National Statistical Office',
  },
  // --- Global -------------------------------------------------------------
  {
    title: 'US CPI',
    region: 'US',
    indicatorCode: 'US.CPI.YOY',
    dayOfMonth: 11,
    timeIst: '18:00',
    importance: 'CRITICAL',
    periodLagMonths: 1,
    sourceName: 'US Bureau of Labor Statistics',
  },
  {
    title: 'US Nonfarm Payrolls',
    region: 'US',
    indicatorCode: 'US.NFP.CHANGE',
    dayOfMonth: 5,
    timeIst: '18:00',
    importance: 'CRITICAL',
    periodLagMonths: 1,
    sourceName: 'US Bureau of Labor Statistics',
  },
  {
    title: 'China GDP',
    region: 'CN',
    indicatorCode: 'CN.GDP.GROWTH',
    dayOfMonth: 17,
    timeIst: '07:30',
    importance: 'HIGH',
    periodLagMonths: 1,
    months: [1, 4, 7, 10],
    sourceName: 'National Bureau of Statistics of China',
  },
];

export interface FixedRelease {
  title: string;
  region: string;
  /** ISO datetime with offset. */
  scheduledAt: string;
  importance: ReleaseImportance;
  period?: string;
  sourceName: string;
  notes?: string;
  indicatorCode?: string;
}

/**
 * Committee-set dates. MPC meets six times a fiscal year; the RBI publishes
 * the schedule in advance. FOMC dates come from the Fed's own calendar.
 */
export const FIXED_RELEASES: FixedRelease[] = [
  { title: 'RBI Monetary Policy Committee Decision', region: 'IN', scheduledAt: '2026-08-06T10:00:00+05:30', importance: 'CRITICAL', period: 'Aug 2026', sourceName: 'Reserve Bank of India', indicatorCode: 'IN.REPO.RATE', notes: 'Resolution at 10:00 IST, Governor’s statement and press conference follow.' },
  { title: 'RBI Monetary Policy Committee Decision', region: 'IN', scheduledAt: '2026-10-01T10:00:00+05:30', importance: 'CRITICAL', period: 'Oct 2026', sourceName: 'Reserve Bank of India', indicatorCode: 'IN.REPO.RATE' },
  { title: 'RBI Monetary Policy Committee Decision', region: 'IN', scheduledAt: '2026-12-04T10:00:00+05:30', importance: 'CRITICAL', period: 'Dec 2026', sourceName: 'Reserve Bank of India', indicatorCode: 'IN.REPO.RATE' },
  { title: 'RBI Monetary Policy Committee Decision', region: 'IN', scheduledAt: '2027-02-05T10:00:00+05:30', importance: 'CRITICAL', period: 'Feb 2027', sourceName: 'Reserve Bank of India', indicatorCode: 'IN.REPO.RATE' },
  { title: 'Union Budget FY28', region: 'IN', scheduledAt: '2027-02-01T11:00:00+05:30', importance: 'CRITICAL', period: 'FY28', sourceName: 'Ministry of Finance', notes: 'Finance Minister’s speech, followed by the Budget at a Glance and Receipt Budget documents.' },
  { title: 'Economic Survey FY27', region: 'IN', scheduledAt: '2027-01-31T12:00:00+05:30', importance: 'HIGH', period: 'FY27', sourceName: 'Department of Economic Affairs' },
  { title: 'RBI Financial Stability Report', region: 'IN', scheduledAt: '2026-12-22T17:00:00+05:30', importance: 'HIGH', sourceName: 'Reserve Bank of India', indicatorCode: 'IN.GNPA.RATIO' },
  { title: 'FOMC Rate Decision', region: 'US', scheduledAt: '2026-09-16T23:30:00+05:30', importance: 'CRITICAL', sourceName: 'US Federal Reserve', indicatorCode: 'US.FEDFUNDS' },
  { title: 'FOMC Rate Decision', region: 'US', scheduledAt: '2026-11-04T23:30:00+05:30', importance: 'CRITICAL', sourceName: 'US Federal Reserve', indicatorCode: 'US.FEDFUNDS' },
  { title: 'FOMC Rate Decision', region: 'US', scheduledAt: '2026-12-16T23:30:00+05:30', importance: 'CRITICAL', sourceName: 'US Federal Reserve', indicatorCode: 'US.FEDFUNDS' },
  { title: 'ECB Governing Council Decision', region: 'EU', scheduledAt: '2026-09-10T17:45:00+05:30', importance: 'HIGH', sourceName: 'European Central Bank', indicatorCode: 'EU.ECB.DEPO' },
];

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export interface GeneratedRelease {
  title: string;
  region: string;
  indicatorCode?: string;
  scheduledAt: Date;
  period: string;
  importance: ReleaseImportance;
  sourceName: string;
  sourceUrl?: string;
}

/**
 * Expand the recurrence rules across a window.
 *
 * Dates land on the stated day of the month, pushed to the next weekday when
 * they fall on a weekend — the convention Indian agencies actually follow.
 */
export function generateReleases(from: Date, months: number): GeneratedRelease[] {
  const out: GeneratedRelease[] = [];

  for (let m = 0; m < months; m += 1) {
    const anchor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + m, 1));

    for (const rule of RECURRING_RELEASES) {
      if (rule.months && !rule.months.includes(anchor.getUTCMonth() + 1)) continue;

      const daysInMonth = new Date(
        Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0),
      ).getUTCDate();
      const day = Math.min(rule.dayOfMonth, daysInMonth);

      const [hh, mm] = rule.timeIst.split(':').map(Number);
      // IST is UTC+5:30.
      const scheduled = new Date(
        Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), day, hh - 5, mm - 30),
      );
      while (scheduled.getUTCDay() === 0 || scheduled.getUTCDay() === 6) {
        scheduled.setUTCDate(scheduled.getUTCDate() + 1);
      }

      const periodDate = new Date(
        Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - rule.periodLagMonths, 1),
      );

      out.push({
        title: rule.title,
        region: rule.region,
        indicatorCode: rule.indicatorCode,
        scheduledAt: scheduled,
        period: `${MONTH_NAMES[periodDate.getUTCMonth()]} ${periodDate.getUTCFullYear()}`,
        importance: rule.importance,
        sourceName: rule.sourceName,
        sourceUrl: rule.sourceUrl,
      });
    }
  }

  return out.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
}
