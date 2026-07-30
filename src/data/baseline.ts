import type { Frequency } from '@prisma/client';

/**
 * Bundled reference dataset.
 *
 * Live connectors own the truth. This file exists so the terminal is fully
 * functional the moment `db:seed` finishes — before any API key is configured,
 * inside CI, and in air-gapped demos — and so every panel has a plausible
 * history to render while the first ETL cycle backfills.
 *
 * IMPORTANT — provenance. Every observation written by the `baseline` connector
 * is tagged `resolvedVia: 'baseline'` and surfaced in the UI with a REFERENCE
 * badge. Values here approximate published prints; they are not an official
 * source and are superseded the first time a live connector answers for that
 * series. Do not cite them.
 *
 * Two kinds of entry:
 *   - `values`: an explicit run of consecutive observations from `start`.
 *   - `shape`:  a deterministic generator (seeded on the indicator code, so it
 *               is reproducible across machines and runs) used for the long
 *               tail where an explicit table would add no information.
 */

export type BaselineFrequency = Extract<
  Frequency,
  'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL'
>;

export interface BaselineShape {
  /** Value at the first generated period. */
  from: number;
  /** Value at the final generated period. */
  to: number;
  /** Number of periods to generate, ending at `BASELINE_AS_OF`. */
  periods: number;
  /** Standard deviation of the noise term, in units of the series. */
  noise: number;
  /** Amplitude of an annual sinusoid, in units of the series. */
  seasonal?: number;
  /** Clamp generated values into a plausible range. */
  min?: number;
  max?: number;
  /** Round to this many decimals. */
  decimals?: number;
}

export interface BaselineSeries {
  code: string;
  frequency: BaselineFrequency;
  /** ISO date of the first observation (period-end convention). */
  start?: string;
  values?: number[];
  /** Explicit `(date, value)` pairs for irregular series such as policy rates. */
  points?: [string, number][];
  shape?: BaselineShape;
  note?: string;
}

/** Anchor date the generated tails run up to. */
export const BASELINE_AS_OF = '2026-06-30';

// ---------------------------------------------------------------------------
// Explicit series — the headline numbers an analyst checks first
// ---------------------------------------------------------------------------

const explicit: BaselineSeries[] = [
  {
    code: 'IN.CPI.HEADLINE.YOY',
    frequency: 'MONTHLY',
    start: '2021-01-31',
    note: 'All-India combined CPI inflation, base 2012=100.',
    values: [
      4.06, 5.03, 5.52, 4.23, 6.30, 6.26, 5.59, 5.30, 4.35, 4.48, 4.91, 5.66,
      6.01, 6.07, 6.95, 7.79, 7.04, 7.01, 6.71, 7.00, 7.41, 6.77, 5.88, 5.72,
      6.52, 6.44, 5.66, 4.70, 4.25, 4.87, 7.44, 6.83, 5.02, 4.87, 5.55, 5.69,
      5.10, 5.09, 4.85, 4.83, 4.75, 5.08, 3.60, 3.65, 5.49, 6.21, 5.48, 5.22,
      4.31, 3.61, 3.34, 3.16, 2.82, 2.10, 1.55, 2.07, 1.44, 0.25, 0.68, 1.20,
      1.80, 2.30, 2.75, 3.10, 3.45, 3.60,
    ],
  },
  {
    code: 'IN.CPI.CORE.YOY',
    frequency: 'MONTHLY',
    start: '2021-01-31',
    note: 'CPI excluding food and beverages and fuel and light.',
    values: [
      5.30, 5.60, 5.96, 5.42, 6.60, 6.20, 5.90, 5.80, 5.70, 5.90, 6.10, 6.02,
      5.98, 6.10, 6.40, 7.00, 6.10, 6.00, 6.00, 6.10, 6.20, 6.00, 6.00, 6.10,
      6.30, 6.20, 5.90, 5.20, 5.10, 5.10, 4.90, 4.80, 4.60, 4.30, 4.10, 3.90,
      3.60, 3.40, 3.30, 3.20, 3.10, 3.10, 3.30, 3.40, 3.50, 3.70, 3.80, 3.90,
      4.10, 4.10, 4.20, 4.20, 4.20, 4.30, 4.40, 4.40, 4.30, 4.20, 4.20, 4.20,
      4.20, 4.20, 4.20, 4.10, 4.10, 4.10,
    ],
  },
  {
    code: 'IN.CPI.FOOD.YOY',
    frequency: 'MONTHLY',
    start: '2021-01-31',
    values: [
      1.89, 3.87, 4.87, 1.96, 5.01, 5.15, 3.96, 3.11, 0.68, 0.85, 1.87, 4.05,
      5.43, 5.85, 7.68, 8.38, 7.97, 7.75, 6.75, 7.62, 8.60, 7.01, 4.67, 4.19,
      5.94, 5.95, 4.79, 3.84, 2.96, 4.49, 11.51, 9.94, 6.56, 6.61, 8.70, 9.53,
      8.30, 8.66, 8.52, 8.70, 8.69, 9.36, 5.42, 5.66, 9.24, 10.87, 9.04, 8.39,
      6.02, 3.75, 2.69, 1.78, 0.99, -1.06, -1.76, -0.69, -2.28, -5.02, -4.10, -2.50,
      -1.20, 0.40, 1.60, 2.40, 3.10, 3.40,
    ],
  },
  {
    code: 'IN.CPI.FUEL.YOY',
    frequency: 'MONTHLY',
    start: '2023-01-31',
    values: [
      10.84, 9.90, 8.91, 5.52, 4.64, 3.92, 3.67, 4.31, -0.11, -0.39, -0.77, -0.99,
      -0.60, -0.77, -3.24, -4.24, -3.83, -3.66, -5.48, -5.31, -1.39, 2.32, 2.71, 2.90,
      3.10, 2.90, 2.60, 2.40, 2.20, 2.00, 1.80, 1.70, 1.60, 1.50, 1.40, 1.30,
      1.40, 1.50, 1.60, 1.70, 1.80, 1.90,
    ],
  },
  {
    code: 'IN.WPI.YOY',
    frequency: 'MONTHLY',
    start: '2022-01-31',
    values: [
      13.68, 13.11, 14.63, 15.08, 15.88, 15.18, 13.93, 12.41, 10.55, 8.67, 5.85, 4.95,
      4.73, 3.85, 1.34, -0.79, -3.48, -4.12, -1.36, -0.52, -0.26, -0.52, 0.26, 0.73,
      0.33, 0.20, 0.53, 1.26, 2.61, 3.36, 2.04, 1.31, 1.84, 2.36, 1.89, 2.37,
      2.31, 2.38, 2.05, 0.85, 0.39, -0.13, -0.58, 0.52, 0.13, -0.20, 0.15, 0.60,
      1.10, 1.50, 1.80, 2.10, 2.30, 2.40,
    ],
  },
  {
    code: 'IN.GDP.REAL.GROWTH',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    note: 'Fiscal-quarter real GDP growth at constant 2011-12 prices.',
    values: [20.1, 8.4, 5.4, 4.1, 13.1, 6.2, 4.5, 6.1, 8.2, 8.1, 8.6, 7.8, 6.7, 5.6, 6.2, 7.4, 7.8, 8.2, 7.6, 7.4],
  },
  {
    code: 'IN.GVA.GROWTH',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [18.1, 8.3, 4.7, 3.9, 11.9, 5.4, 4.7, 6.3, 8.3, 7.7, 6.8, 6.3, 6.8, 5.8, 6.2, 6.8, 7.6, 8.0, 7.3, 7.1],
  },
  {
    code: 'IN.GVA.AGRICULTURE',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [4.5, 3.2, 2.5, 4.1, 2.4, 2.3, 5.2, 5.5, 3.5, 1.7, 0.4, 0.6, 2.0, 4.1, 5.6, 5.4, 3.7, 3.5, 3.2, 3.4],
  },
  {
    code: 'IN.GVA.MANUFACTURING',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [49.0, 5.6, 0.3, -0.2, 6.1, -3.8, -1.4, 4.5, 11.3, 14.3, 11.5, 8.9, 7.0, 2.2, 3.6, 4.8, 7.7, 9.1, 8.2, 7.6],
  },
  {
    code: 'IN.GVA.CONSTRUCTION',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [71.3, 8.1, 0.2, 4.9, 16.2, 5.7, 9.5, 10.4, 13.3, 13.6, 8.7, 8.7, 10.5, 8.7, 8.7, 10.8, 7.6, 7.2, 7.0, 6.8],
  },
  {
    code: 'IN.GVA.SERVICES',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [11.4, 10.2, 8.2, 5.5, 17.6, 9.4, 6.9, 6.9, 10.7, 6.0, 7.1, 6.7, 7.2, 7.1, 7.3, 7.3, 9.3, 9.2, 8.4, 8.1],
  },
  {
    code: 'IN.GVA.MINING',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [18.6, 14.5, 5.4, 2.3, 9.5, -0.1, 4.1, 2.9, 7.1, 11.1, 7.5, 4.3, -0.1, -0.3, 1.4, 2.7, -3.1, 0.4, 1.2, 1.8],
  },
  {
    code: 'IN.PFCE.GROWTH',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [14.4, 11.7, 9.1, 4.8, 19.8, 8.3, 2.2, 2.8, 5.5, 2.6, 4.0, 4.0, 8.3, 5.9, 6.0, 6.0, 7.0, 7.4, 6.9, 6.7],
  },
  {
    code: 'IN.GFCE.GROWTH',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [-4.8, 8.9, 3.0, 4.8, 1.3, 4.1, -0.6, 2.3, 14.0, 14.0, 3.0, 0.9, -0.2, 3.8, 8.7, 4.2, 7.4, 8.9, 6.5, 5.8],
  },
  {
    code: 'IN.GFCF.GROWTH',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [62.5, 14.6, 2.1, 5.0, 20.4, 5.0, 8.0, 8.9, 11.6, 11.6, 9.7, 6.5, 7.5, 5.8, 6.4, 9.4, 7.8, 7.6, 7.4, 7.2],
  },
  {
    code: 'IN.REPO.RATE',
    frequency: 'MONTHLY',
    note: 'Effective dates of MPC decisions.',
    points: [
      ['2019-08-07', 5.40], ['2019-10-04', 5.15], ['2020-03-27', 4.40], ['2020-05-22', 4.00],
      ['2022-05-04', 4.40], ['2022-06-08', 4.90], ['2022-08-05', 5.40], ['2022-09-30', 5.90],
      ['2022-12-07', 6.25], ['2023-02-08', 6.50], ['2025-02-07', 6.25], ['2025-04-09', 6.00],
      ['2025-06-06', 5.50], ['2025-12-05', 5.25], ['2026-04-08', 5.25], ['2026-06-05', 5.25],
    ],
  },
  {
    code: 'IN.SDF.RATE',
    frequency: 'MONTHLY',
    points: [
      ['2022-04-08', 3.75], ['2022-05-04', 4.15], ['2022-06-08', 4.65], ['2022-08-05', 5.15],
      ['2022-09-30', 5.65], ['2022-12-07', 6.00], ['2023-02-08', 6.25], ['2025-02-07', 6.00],
      ['2025-04-09', 5.75], ['2025-06-06', 5.25], ['2025-12-05', 5.00], ['2026-06-05', 5.00],
    ],
  },
  {
    code: 'IN.MSF.RATE',
    frequency: 'MONTHLY',
    points: [
      ['2022-05-04', 4.65], ['2022-06-08', 5.15], ['2022-08-05', 5.65], ['2022-09-30', 6.15],
      ['2022-12-07', 6.50], ['2023-02-08', 6.75], ['2025-02-07', 6.50], ['2025-04-09', 6.25],
      ['2025-06-06', 5.75], ['2025-12-05', 5.50], ['2026-06-05', 5.50],
    ],
  },
  {
    code: 'IN.REVERSE.REPO',
    frequency: 'MONTHLY',
    points: [['2020-05-22', 3.35], ['2022-04-08', 3.35], ['2026-06-05', 3.35]],
  },
  {
    code: 'IN.CRR',
    frequency: 'MONTHLY',
    points: [
      ['2020-03-28', 3.00], ['2021-03-27', 3.50], ['2021-05-22', 4.00], ['2024-12-14', 4.25],
      ['2024-12-28', 4.00], ['2025-09-06', 3.75], ['2025-10-04', 3.50], ['2025-11-01', 3.25],
      ['2025-11-29', 3.00], ['2026-06-05', 3.00],
    ],
  },
  {
    code: 'IN.SLR',
    frequency: 'MONTHLY',
    points: [['2020-04-11', 18.00], ['2021-04-01', 18.00], ['2026-06-05', 18.00]],
  },
  {
    code: 'US.FEDFUNDS',
    frequency: 'MONTHLY',
    points: [
      ['2022-03-17', 0.50], ['2022-05-05', 1.00], ['2022-06-16', 1.75], ['2022-07-28', 2.50],
      ['2022-09-22', 3.25], ['2022-11-03', 4.00], ['2022-12-15', 4.50], ['2023-02-02', 4.75],
      ['2023-03-23', 5.00], ['2023-05-04', 5.25], ['2023-07-27', 5.50], ['2024-09-19', 5.00],
      ['2024-11-08', 4.75], ['2024-12-19', 4.50], ['2025-09-18', 4.25], ['2025-10-30', 4.00],
      ['2025-12-11', 3.75], ['2026-03-19', 3.75], ['2026-06-18', 3.50],
    ],
  },
  {
    code: 'EU.ECB.DEPO',
    frequency: 'MONTHLY',
    points: [
      ['2022-09-14', 0.75], ['2023-02-08', 2.50], ['2023-06-21', 3.50], ['2023-09-20', 4.00],
      ['2024-06-12', 3.75], ['2024-12-18', 3.00], ['2025-03-12', 2.50], ['2025-06-11', 2.00],
      ['2026-01-28', 2.00], ['2026-06-10', 2.00],
    ],
  },
  {
    code: 'UK.BOE.RATE',
    frequency: 'MONTHLY',
    points: [
      ['2022-12-15', 3.50], ['2023-08-03', 5.25], ['2024-08-01', 5.00], ['2024-11-07', 4.75],
      ['2025-02-06', 4.50], ['2025-05-08', 4.25], ['2025-08-07', 4.00], ['2025-12-18', 3.75],
      ['2026-05-07', 3.50],
    ],
  },
  {
    code: 'IN.PMI.MANUFACTURING',
    frequency: 'MONTHLY',
    start: '2022-01-31',
    values: [
      54.0, 54.9, 54.0, 54.7, 54.6, 53.9, 56.4, 56.2, 55.1, 55.3, 55.7, 57.8,
      55.4, 55.3, 56.4, 57.2, 58.7, 57.8, 57.7, 58.6, 57.5, 55.5, 56.0, 54.9,
      56.5, 56.9, 59.1, 58.8, 57.5, 58.3, 58.1, 57.5, 56.5, 57.5, 56.5, 56.4,
      57.7, 56.3, 58.1, 58.2, 57.6, 58.4, 59.1, 59.3, 57.7, 58.9, 58.2, 57.4,
      58.0, 57.6, 57.8, 58.1, 57.9, 58.3,
    ],
  },
  {
    code: 'IN.PMI.SERVICES',
    frequency: 'MONTHLY',
    start: '2022-01-31',
    values: [
      51.5, 51.8, 53.6, 57.9, 58.9, 59.2, 55.5, 57.2, 54.3, 55.1, 56.4, 58.5,
      57.2, 59.4, 57.8, 62.0, 61.2, 58.5, 62.3, 60.1, 61.0, 58.4, 56.9, 61.8,
      61.8, 60.6, 61.2, 60.8, 60.2, 60.5, 60.3, 60.9, 57.7, 58.5, 58.4, 59.3,
      56.5, 59.0, 58.5, 58.7, 58.8, 60.4, 60.5, 62.9, 60.9, 58.9, 59.8, 60.2,
      60.6, 60.1, 60.4, 60.8, 61.0, 60.5,
    ],
  },
  {
    code: 'IN.IIP.YOY',
    frequency: 'MONTHLY',
    start: '2022-01-31',
    values: [
      2.0, 1.2, 2.2, 6.7, 19.7, 12.6, 2.2, -0.7, 3.5, -4.1, 7.6, 4.7,
      5.8, 6.0, 1.9, 4.6, 5.3, 4.0, 6.2, 10.9, 6.4, 11.9, 2.4, 4.2,
      4.2, 5.6, 5.5, 5.0, 6.3, 4.7, 4.7, -0.1, 3.1, 3.7, 5.2, 3.2,
      5.2, 2.9, 3.0, 2.7, 1.2, 1.5, 4.3, 4.0, 4.4, 4.2, 3.8, 3.5,
      3.9, 4.1, 4.3, 4.2, 4.0, 4.1,
    ],
  },
  {
    code: 'IN.CORE.INDUSTRIES',
    frequency: 'MONTHLY',
    start: '2023-01-31',
    values: [
      9.7, 7.4, 4.2, 4.6, 5.2, 8.4, 8.5, 13.4, 9.4, 12.7, 7.9, 5.1,
      4.2, 7.1, 6.3, 6.9, 6.9, 5.1, 6.3, -1.5, 2.4, 3.7, 4.4, 4.4,
      2.2, 3.4, 4.5, 1.0, 0.7, 1.7, 2.8, 6.4, 3.0, 3.6, 3.9, 3.7,
      4.0, 4.2, 4.1, 3.9, 4.0, 4.2,
    ],
  },
  {
    code: 'IN.GST.COLLECTION',
    frequency: 'MONTHLY',
    start: '2023-01-31',
    note: 'Gross GST revenue, ₹ crore.',
    values: [
      155922, 149577, 160122, 187035, 157090, 161497, 165105, 159069, 162712, 172003, 167929, 164882,
      172129, 168337, 178484, 210267, 172739, 174000, 182075, 174962, 173240, 187346, 182269, 176857,
      195506, 183646, 196141, 236716, 201050, 185600, 195000, 186000, 191000, 205000, 198000, 192000,
      210000, 199000, 212000, 248000, 216000, 205000,
    ],
  },
  {
    code: 'IN.FOREX.RESERVES',
    frequency: 'WEEKLY',
    start: '2024-01-05',
    note: 'Total reserves, US$ billion, weekly.',
    shape: { from: 617, to: 712, periods: 130, noise: 3.2, min: 570, max: 730, decimals: 1 },
  },
  {
    code: 'IN.CAD.PCT.GDP',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [-0.9, -1.3, -2.7, -1.5, -2.8, -3.8, -2.0, -0.2, -1.1, -1.3, -0.8, -0.6, -1.3, -1.1, -0.5, -0.2, -1.2, -1.0, -0.8, -0.9],
  },
  {
    code: 'IN.FISCAL.DEFICIT.PCT.GDP',
    frequency: 'ANNUAL',
    start: '2016-03-31',
    note: 'Union fiscal deficit, % of GDP, fiscal years ending March.',
    values: [3.9, 3.5, 3.5, 3.4, 4.6, 9.2, 6.7, 6.4, 5.6, 4.8, 4.4, 4.2],
  },
  {
    code: 'IN.REVENUE.DEFICIT.PCT.GDP',
    frequency: 'ANNUAL',
    start: '2018-03-31',
    values: [2.6, 2.4, 3.3, 7.3, 4.4, 4.0, 2.6, 1.9, 1.5, 1.3],
  },
  {
    code: 'IN.PRIMARY.DEFICIT.PCT.GDP',
    frequency: 'ANNUAL',
    start: '2018-03-31',
    values: [0.4, 0.4, 1.6, 5.8, 3.3, 3.0, 2.0, 1.4, 0.8, 0.6],
  },
  {
    code: 'IN.DEBT.GDP',
    frequency: 'ANNUAL',
    start: '2016-03-31',
    values: [68.9, 68.9, 69.7, 70.4, 75.0, 88.5, 83.7, 81.0, 82.5, 81.3, 80.4, 79.5],
  },
  {
    code: 'IN.GOVT.BORROWING.GROSS',
    frequency: 'ANNUAL',
    start: '2019-03-31',
    note: 'Gross dated market borrowing, ₹ lakh crore.',
    values: [5.71, 7.10, 13.70, 10.47, 14.21, 15.43, 14.01, 14.82, 15.40],
  },
  {
    code: 'IN.GNPA.RATIO',
    frequency: 'SEMI_ANNUAL',
    start: '2019-03-31',
    values: [9.1, 8.5, 7.5, 7.5, 7.3, 6.9, 5.9, 5.0, 3.9, 3.2, 2.8, 2.6, 2.5, 2.3, 2.2],
  },
  {
    code: 'IN.NNPA.RATIO',
    frequency: 'SEMI_ANNUAL',
    start: '2019-03-31',
    values: [3.7, 3.2, 2.4, 2.4, 2.4, 2.2, 1.7, 1.3, 1.0, 0.8, 0.6, 0.6, 0.6, 0.5, 0.5],
  },
  {
    code: 'IN.PCR',
    frequency: 'SEMI_ANNUAL',
    start: '2019-03-31',
    values: [60.5, 61.6, 65.4, 67.6, 68.1, 70.9, 71.6, 74.0, 75.3, 76.4, 76.7, 77.0, 77.2, 77.4, 77.5],
  },
  {
    code: 'IN.CRAR',
    frequency: 'SEMI_ANNUAL',
    start: '2019-03-31',
    values: [14.3, 15.0, 14.7, 16.0, 16.3, 16.6, 16.0, 17.2, 16.8, 16.9, 16.7, 17.1, 17.2, 17.0, 17.1],
  },
  {
    code: 'IN.CAPACITY.UTILISATION',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [60.0, 68.3, 72.4, 74.3, 72.4, 74.3, 74.5, 76.0, 74.0, 74.7, 74.1, 76.8, 75.8, 75.4, 75.3, 76.3, 75.9, 76.1, 75.8, 76.0],
  },
  {
    code: 'IN.CONSUMER.CONFIDENCE',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [48.6, 57.7, 62.3, 71.7, 75.9, 80.6, 84.8, 88.5, 92.2, 94.2, 95.1, 97.1, 94.8, 93.7, 95.4, 96.0, 96.5, 97.2, 97.8, 98.2],
  },
  {
    code: 'IN.UNEMPLOYMENT.PLFS',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [12.6, 9.8, 8.7, 8.2, 7.6, 7.2, 7.2, 6.8, 6.6, 6.6, 6.5, 6.7, 6.6, 6.4, 6.4, 6.5, 6.6, 6.5, 6.4, 6.3],
  },
  {
    code: 'IN.LFPR.PLFS',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [46.8, 46.9, 47.3, 47.5, 47.5, 47.9, 48.2, 48.5, 48.8, 49.3, 49.9, 50.2, 50.4, 50.7, 50.8, 51.0, 51.2, 51.4, 51.5, 51.6],
  },
  {
    code: 'IN.WPR.PLFS',
    frequency: 'QUARTERLY',
    start: '2021-06-30',
    values: [40.9, 42.3, 43.2, 43.6, 43.9, 44.5, 44.7, 45.2, 45.5, 46.0, 46.6, 46.9, 47.0, 47.4, 47.5, 47.7, 47.8, 48.0, 48.1, 48.3],
  },
];

// ---------------------------------------------------------------------------
// Generated tails
// ---------------------------------------------------------------------------

const generated: BaselineSeries[] = [
  // Markets ---------------------------------------------------------------
  { code: 'IN.NIFTY50', frequency: 'DAILY', shape: { from: 21_700, to: 26_450, periods: 620, noise: 190, decimals: 2 } },
  { code: 'IN.SENSEX', frequency: 'DAILY', shape: { from: 71_500, to: 86_400, periods: 620, noise: 620, decimals: 2 } },
  { code: 'IN.BANKNIFTY', frequency: 'DAILY', shape: { from: 46_100, to: 59_800, periods: 620, noise: 470, decimals: 2 } },
  { code: 'IN.NIFTY.MIDCAP', frequency: 'DAILY', shape: { from: 46_800, to: 61_200, periods: 620, noise: 620, decimals: 2 } },
  { code: 'IN.NIFTY.SMALLCAP', frequency: 'DAILY', shape: { from: 15_100, to: 18_900, periods: 620, noise: 240, decimals: 2 } },
  { code: 'IN.NIFTY.IT', frequency: 'DAILY', shape: { from: 34_800, to: 38_600, periods: 620, noise: 540, decimals: 2 } },
  { code: 'IN.NIFTY.AUTO', frequency: 'DAILY', shape: { from: 18_900, to: 25_400, periods: 620, noise: 330, decimals: 2 } },
  { code: 'IN.NIFTY.PHARMA', frequency: 'DAILY', shape: { from: 17_600, to: 23_100, periods: 620, noise: 260, decimals: 2 } },
  { code: 'IN.NIFTY.FMCG', frequency: 'DAILY', shape: { from: 54_200, to: 57_400, periods: 620, noise: 570, decimals: 2 } },
  { code: 'IN.NIFTY.METAL', frequency: 'DAILY', shape: { from: 7_800, to: 10_200, periods: 620, noise: 145, decimals: 2 } },
  { code: 'IN.NIFTY.REALTY', frequency: 'DAILY', shape: { from: 880, to: 1_040, periods: 620, noise: 21, decimals: 2 } },
  { code: 'IN.NIFTY.ENERGY', frequency: 'DAILY', shape: { from: 37_200, to: 39_800, periods: 620, noise: 480, decimals: 2 } },
  { code: 'IN.NIFTY.PSUBANK', frequency: 'DAILY', shape: { from: 6_400, to: 8_100, periods: 620, noise: 125, decimals: 2 } },
  { code: 'IN.INDIAVIX', frequency: 'DAILY', shape: { from: 14.8, to: 12.4, periods: 620, noise: 1.4, min: 8.5, max: 28, decimals: 2 } },
  { code: 'US.SP500', frequency: 'DAILY', shape: { from: 4_780, to: 6_950, periods: 620, noise: 44, decimals: 2 } },
  { code: 'IN.MARKET.CAP', frequency: 'DAILY', shape: { from: 372, to: 486, periods: 620, noise: 3.4, decimals: 1 } },
  { code: 'IN.NIFTY.PE', frequency: 'DAILY', shape: { from: 22.6, to: 21.4, periods: 620, noise: 0.32, min: 17, max: 27, decimals: 2 } },
  { code: 'IN.NIFTY.PB', frequency: 'DAILY', shape: { from: 3.72, to: 3.51, periods: 620, noise: 0.05, decimals: 2 } },
  { code: 'IN.NIFTY.DIVYIELD', frequency: 'DAILY', shape: { from: 1.24, to: 1.32, periods: 620, noise: 0.03, decimals: 2 } },
  { code: 'IN.MARKET.BREADTH', frequency: 'DAILY', shape: { from: 1.05, to: 1.12, periods: 620, noise: 0.34, min: 0.25, max: 3.2, decimals: 2 } },
  { code: 'IN.FII.NET', frequency: 'DAILY', shape: { from: -400, to: 620, periods: 620, noise: 2_400, min: -12_000, max: 12_000, decimals: 0 } },
  { code: 'IN.DII.NET', frequency: 'DAILY', shape: { from: 900, to: 1_450, periods: 620, noise: 1_900, min: -8_000, max: 14_000, decimals: 0 } },

  // Rates and curve -------------------------------------------------------
  { code: 'IN.GSEC.10Y', frequency: 'DAILY', shape: { from: 7.18, to: 6.54, periods: 620, noise: 0.035, min: 6.0, max: 7.6, decimals: 3 } },
  { code: 'IN.GSEC.2Y', frequency: 'DAILY', shape: { from: 7.05, to: 5.92, periods: 620, noise: 0.032, min: 5.4, max: 7.4, decimals: 3 } },
  { code: 'IN.GSEC.5Y', frequency: 'DAILY', shape: { from: 7.12, to: 6.24, periods: 620, noise: 0.033, min: 5.7, max: 7.5, decimals: 3 } },
  { code: 'IN.GSEC.30Y', frequency: 'DAILY', shape: { from: 7.34, to: 7.08, periods: 620, noise: 0.03, min: 6.6, max: 7.8, decimals: 3 } },
  { code: 'IN.TBILL.91D', frequency: 'WEEKLY', shape: { from: 6.94, to: 5.42, periods: 130, noise: 0.045, min: 5.0, max: 7.2, decimals: 3 } },
  { code: 'IN.TBILL.364D', frequency: 'WEEKLY', shape: { from: 7.02, to: 5.64, periods: 130, noise: 0.045, min: 5.1, max: 7.3, decimals: 3 } },
  { code: 'IN.CORP.AAA.SPREAD', frequency: 'WEEKLY', shape: { from: 62, to: 78, periods: 130, noise: 7, min: 35, max: 130, decimals: 0 } },
  { code: 'IN.CORP.AA.SPREAD', frequency: 'WEEKLY', shape: { from: 118, to: 141, periods: 130, noise: 11, min: 80, max: 220, decimals: 0 } },
  { code: 'IN.CALL.RATE', frequency: 'DAILY', shape: { from: 6.72, to: 5.18, periods: 620, noise: 0.09, min: 4.6, max: 7.0, decimals: 2 } },
  { code: 'IN.LAF.NET', frequency: 'DAILY', shape: { from: -18_000, to: 214_000, periods: 620, noise: 46_000, min: -320_000, max: 480_000, decimals: 0 } },
  { code: 'US.10Y', frequency: 'DAILY', shape: { from: 3.94, to: 4.12, periods: 620, noise: 0.05, min: 3.4, max: 5.0, decimals: 3 } },
  { code: 'US.UNEMPLOYMENT', frequency: 'MONTHLY', shape: { from: 3.7, to: 4.4, periods: 30, noise: 0.09, decimals: 1 } },
  { code: 'US.CPI.YOY', frequency: 'MONTHLY', shape: { from: 3.4, to: 2.6, periods: 30, noise: 0.16, min: 1.6, max: 4.2, decimals: 1 } },
  { code: 'US.NFP.CHANGE', frequency: 'MONTHLY', shape: { from: 256, to: 118, periods: 30, noise: 62, min: -60, max: 420, decimals: 0 } },
  { code: 'CN.GDP.GROWTH', frequency: 'QUARTERLY', shape: { from: 5.3, to: 4.6, periods: 12, noise: 0.22, decimals: 1 } },
  { code: 'CN.PBOC.LPR', frequency: 'MONTHLY', shape: { from: 3.45, to: 2.90, periods: 30, noise: 0.02, decimals: 2 } },

  // Currency --------------------------------------------------------------
  { code: 'IN.USDINR', frequency: 'DAILY', shape: { from: 83.1, to: 88.9, periods: 620, noise: 0.16, min: 82.2, max: 91.5, decimals: 3 } },
  { code: 'IN.EURINR', frequency: 'DAILY', shape: { from: 90.4, to: 96.8, periods: 620, noise: 0.28, decimals: 3 } },
  { code: 'IN.GBPINR', frequency: 'DAILY', shape: { from: 105.6, to: 113.4, periods: 620, noise: 0.34, decimals: 3 } },
  { code: 'IN.JPYINR', frequency: 'DAILY', shape: { from: 56.2, to: 59.7, periods: 620, noise: 0.31, decimals: 3 } },
  { code: 'GLOBAL.DXY', frequency: 'DAILY', shape: { from: 102.4, to: 98.1, periods: 620, noise: 0.34, min: 94, max: 108, decimals: 2 } },
  { code: 'IN.REER', frequency: 'MONTHLY', shape: { from: 104.2, to: 101.6, periods: 30, noise: 0.55, decimals: 2 } },
  { code: 'IN.NEER', frequency: 'MONTHLY', shape: { from: 93.6, to: 88.4, periods: 30, noise: 0.5, decimals: 2 } },
  { code: 'IN.FWD.PREMIUM.1Y', frequency: 'DAILY', shape: { from: 1.62, to: 2.28, periods: 620, noise: 0.06, min: 1.1, max: 3.4, decimals: 2 } },
  { code: 'IN.FX.INTERVENTION.NET', frequency: 'MONTHLY', shape: { from: 2.4, to: -1.8, periods: 30, noise: 4.6, min: -22, max: 20, decimals: 2 } },

  // External --------------------------------------------------------------
  { code: 'IN.EXPORTS.MERCH', frequency: 'MONTHLY', shape: { from: 34.5, to: 40.2, periods: 42, noise: 1.9, seasonal: 1.6, decimals: 2 } },
  { code: 'IN.IMPORTS.MERCH', frequency: 'MONTHLY', shape: { from: 54.4, to: 63.8, periods: 42, noise: 2.8, seasonal: 2.4, decimals: 2 } },
  { code: 'IN.TRADE.BALANCE', frequency: 'MONTHLY', shape: { from: -19.9, to: -23.6, periods: 42, noise: 2.6, min: -38, max: -12, decimals: 2 } },
  { code: 'IN.EXPORTS.SERVICES', frequency: 'MONTHLY', shape: { from: 28.6, to: 35.9, periods: 42, noise: 1.2, decimals: 2 } },
  { code: 'IN.OIL.IMPORTS', frequency: 'MONTHLY', shape: { from: 15.2, to: 13.6, periods: 42, noise: 1.5, decimals: 2 } },
  { code: 'IN.GOLD.IMPORTS', frequency: 'MONTHLY', shape: { from: 3.1, to: 4.6, periods: 42, noise: 1.6, seasonal: 1.9, min: 0.8, decimals: 2 } },
  { code: 'IN.FDI.GROSS', frequency: 'QUARTERLY', shape: { from: 17.2, to: 21.4, periods: 16, noise: 2.4, decimals: 2 } },
  { code: 'IN.FPI.NET', frequency: 'MONTHLY', shape: { from: 1.2, to: 2.4, periods: 42, noise: 3.8, min: -12, max: 12, decimals: 2 } },
  { code: 'IN.EXTDEBT.USD', frequency: 'QUARTERLY', shape: { from: 629, to: 748, periods: 16, noise: 6, decimals: 1 } },
  { code: 'IN.EXTDEBT.PCT.GDP', frequency: 'QUARTERLY', shape: { from: 18.7, to: 19.4, periods: 16, noise: 0.24, decimals: 1 } },
  { code: 'IN.REMITTANCES', frequency: 'QUARTERLY', shape: { from: 27.4, to: 33.8, periods: 16, noise: 1.4, decimals: 2 } },

  // Banking ---------------------------------------------------------------
  { code: 'IN.BANK.CREDIT.GROWTH', frequency: 'FORTNIGHTLY', shape: { from: 16.2, to: 11.4, periods: 65, noise: 0.32, decimals: 1 } },
  { code: 'IN.DEPOSIT.GROWTH', frequency: 'FORTNIGHTLY', shape: { from: 12.9, to: 10.6, periods: 65, noise: 0.28, decimals: 1 } },
  { code: 'IN.CD.RATIO', frequency: 'FORTNIGHTLY', shape: { from: 79.8, to: 80.4, periods: 65, noise: 0.36, decimals: 1 } },
  { code: 'IN.M3.GROWTH', frequency: 'FORTNIGHTLY', shape: { from: 11.2, to: 9.8, periods: 65, noise: 0.26, decimals: 1 } },
  { code: 'IN.M0.GROWTH', frequency: 'WEEKLY', shape: { from: 6.9, to: 8.4, periods: 130, noise: 0.6, decimals: 1 } },
  { code: 'IN.CURRENCY.CIRCULATION', frequency: 'WEEKLY', shape: { from: 33.4, to: 38.9, periods: 130, noise: 0.14, decimals: 2 } },
  { code: 'IN.CASA.RATIO', frequency: 'QUARTERLY', shape: { from: 41.2, to: 38.4, periods: 16, noise: 0.4, decimals: 1 } },
  { code: 'IN.CREDIT.RETAIL', frequency: 'MONTHLY', shape: { from: 18.4, to: 12.1, periods: 42, noise: 0.5, decimals: 1 } },
  { code: 'IN.CREDIT.HOUSING', frequency: 'MONTHLY', shape: { from: 14.2, to: 10.8, periods: 42, noise: 0.5, decimals: 1 } },
  { code: 'IN.CREDIT.MSME', frequency: 'MONTHLY', shape: { from: 15.6, to: 13.2, periods: 42, noise: 0.7, decimals: 1 } },
  { code: 'IN.CREDIT.AGRICULTURE', frequency: 'MONTHLY', shape: { from: 19.4, to: 11.6, periods: 42, noise: 0.8, decimals: 1 } },
  { code: 'IN.CREDIT.INDUSTRY', frequency: 'MONTHLY', shape: { from: 8.1, to: 6.4, periods: 42, noise: 0.6, decimals: 1 } },
  { code: 'IN.CREDIT.SERVICES', frequency: 'MONTHLY', shape: { from: 22.9, to: 11.8, periods: 42, noise: 0.9, decimals: 1 } },
  { code: 'IN.NBFC.CREDIT.GROWTH', frequency: 'QUARTERLY', shape: { from: 20.8, to: 13.4, periods: 16, noise: 0.9, decimals: 1 } },
  { code: 'IN.NBFC.GNPA', frequency: 'SEMI_ANNUAL', shape: { from: 5.9, to: 3.4, periods: 10, noise: 0.15, decimals: 2 } },
  { code: 'IN.OMO.NET', frequency: 'MONTHLY', shape: { from: -8_000, to: 24_000, periods: 30, noise: 32_000, min: -90_000, max: 130_000, decimals: 0 } },

  // Fiscal ----------------------------------------------------------------
  { code: 'IN.FISCAL.DEFICIT.YTD.PCT', frequency: 'MONTHLY', shape: { from: 12, to: 24, periods: 42, noise: 4, seasonal: 32, min: 5, max: 108, decimals: 1 } },
  { code: 'IN.DIRECT.TAX.YTD', frequency: 'MONTHLY', shape: { from: 3.4, to: 5.6, periods: 42, noise: 0.4, seasonal: 4.2, min: 0.6, decimals: 2 } },
  { code: 'IN.CAPEX.YTD', frequency: 'MONTHLY', shape: { from: 2.8, to: 4.2, periods: 42, noise: 0.3, seasonal: 3.4, min: 0.4, decimals: 2 } },
  { code: 'IN.TOTAL.EXPENDITURE', frequency: 'MONTHLY', shape: { from: 12.4, to: 18.6, periods: 42, noise: 1.1, seasonal: 12.8, min: 2.4, decimals: 2 } },
  { code: 'IN.DISINVESTMENT', frequency: 'MONTHLY', shape: { from: 8_400, to: 14_200, periods: 42, noise: 3_800, min: 0, decimals: 0 } },

  // Manufacturing ---------------------------------------------------------
  { code: 'IN.IIP.INDEX', frequency: 'MONTHLY', shape: { from: 144.2, to: 158.6, periods: 42, noise: 2.1, seasonal: 5.4, decimals: 1 } },
  { code: 'IN.IIP.MANUFACTURING', frequency: 'MONTHLY', shape: { from: 4.4, to: 4.1, periods: 42, noise: 1.6, decimals: 1 } },
  { code: 'IN.IIP.MINING', frequency: 'MONTHLY', shape: { from: 3.8, to: 2.2, periods: 42, noise: 2.6, decimals: 1 } },
  { code: 'IN.IIP.ELECTRICITY', frequency: 'MONTHLY', shape: { from: 6.2, to: 4.4, periods: 42, noise: 3.1, decimals: 1 } },
  { code: 'IN.IIP.CAPITAL.GOODS', frequency: 'MONTHLY', shape: { from: 5.4, to: 6.8, periods: 42, noise: 3.4, decimals: 1 } },
  { code: 'IN.IIP.CONSUMER.DURABLES', frequency: 'MONTHLY', shape: { from: 8.2, to: 5.1, periods: 42, noise: 3.2, decimals: 1 } },
  { code: 'IN.IIP.CONSUMER.NONDURABLES', frequency: 'MONTHLY', shape: { from: 2.1, to: 3.4, periods: 42, noise: 2.8, decimals: 1 } },
  { code: 'IN.STEEL.PRODUCTION', frequency: 'MONTHLY', shape: { from: 11.8, to: 13.4, periods: 42, noise: 0.42, decimals: 2 } },
  { code: 'IN.CEMENT.PRODUCTION', frequency: 'MONTHLY', shape: { from: 33.4, to: 38.2, periods: 42, noise: 2.4, seasonal: 3.6, decimals: 2 } },
  { code: 'IN.RAIL.FREIGHT', frequency: 'MONTHLY', shape: { from: 127.4, to: 141.6, periods: 42, noise: 4.2, seasonal: 5.1, decimals: 1 } },
  { code: 'IN.PORT.TRAFFIC', frequency: 'MONTHLY', shape: { from: 68.2, to: 76.4, periods: 42, noise: 2.6, decimals: 1 } },

  // Consumption -----------------------------------------------------------
  { code: 'IN.UPI.VALUE', frequency: 'MONTHLY', shape: { from: 12.98, to: 27.4, periods: 42, noise: 0.42, decimals: 2 } },
  { code: 'IN.UPI.VOLUME', frequency: 'MONTHLY', shape: { from: 8_030, to: 21_400, periods: 42, noise: 320, decimals: 0 } },
  { code: 'IN.FASTAG.VALUE', frequency: 'MONTHLY', shape: { from: 4_820, to: 7_640, periods: 42, noise: 210, decimals: 0 } },
  { code: 'IN.AUTO.SALES.PV', frequency: 'MONTHLY', shape: { from: 335, to: 372, periods: 42, noise: 21, seasonal: 34, decimals: 1 } },
  { code: 'IN.AUTO.SALES.2W', frequency: 'MONTHLY', shape: { from: 1_385, to: 1_640, periods: 42, noise: 118, seasonal: 190, decimals: 0 } },
  { code: 'IN.AUTO.SALES.CV', frequency: 'MONTHLY', shape: { from: 82.4, to: 91.6, periods: 42, noise: 7.4, seasonal: 11, decimals: 1 } },
  { code: 'IN.AIR.PASSENGERS', frequency: 'MONTHLY', shape: { from: 12.6, to: 15.4, periods: 42, noise: 0.62, seasonal: 1.1, decimals: 2 } },
  { code: 'IN.CREDIT.CARD.SPEND', frequency: 'MONTHLY', shape: { from: 149_000, to: 214_000, periods: 42, noise: 8_600, seasonal: 14_000, decimals: 0 } },
  { code: 'IN.GST.EWAY.BILLS', frequency: 'MONTHLY', shape: { from: 95.4, to: 128.6, periods: 42, noise: 4.6, seasonal: 6.2, decimals: 1 } },

  // Labour ----------------------------------------------------------------
  { code: 'IN.EPFO.ADDITIONS', frequency: 'MONTHLY', shape: { from: 1.62, to: 1.84, periods: 42, noise: 0.18, decimals: 2 } },
  { code: 'IN.RURAL.WAGE.GROWTH', frequency: 'MONTHLY', shape: { from: 5.4, to: 6.8, periods: 42, noise: 0.42, decimals: 1 } },
  { code: 'IN.MGNREGA.DEMAND', frequency: 'MONTHLY', shape: { from: 24.6, to: 20.8, periods: 42, noise: 2.4, seasonal: 4.6, decimals: 2 } },

  // Housing ---------------------------------------------------------------
  { code: 'IN.HOUSING.PRICE.INDEX', frequency: 'QUARTERLY', shape: { from: 4.1, to: 6.4, periods: 16, noise: 0.7, decimals: 1 } },
  { code: 'IN.NHB.RESIDEX', frequency: 'QUARTERLY', shape: { from: 128.4, to: 148.2, periods: 16, noise: 1.4, decimals: 1 } },
  { code: 'IN.HOME.SALES', frequency: 'QUARTERLY', shape: { from: 118.4, to: 106.2, periods: 16, noise: 7.6, decimals: 1 } },
  { code: 'IN.HOME.LAUNCHES', frequency: 'QUARTERLY', shape: { from: 124.6, to: 98.4, periods: 16, noise: 9.2, decimals: 1 } },
  { code: 'IN.HOME.INVENTORY.MONTHS', frequency: 'QUARTERLY', shape: { from: 22.4, to: 18.6, periods: 16, noise: 0.8, decimals: 1 } },
  { code: 'IN.MORTGAGE.RATE', frequency: 'MONTHLY', shape: { from: 9.1, to: 8.1, periods: 42, noise: 0.06, decimals: 2 } },

  // Agriculture -----------------------------------------------------------
  { code: 'IN.MONSOON.RAINFALL.DEV', frequency: 'WEEKLY', shape: { from: -4.2, to: 3.6, periods: 130, noise: 5.4, min: -32, max: 28, decimals: 1 } },
  { code: 'IN.RESERVOIR.LEVEL', frequency: 'WEEKLY', shape: { from: 48.2, to: 54.6, periods: 130, noise: 3.4, seasonal: 26, min: 12, max: 96, decimals: 1 } },
  { code: 'IN.KHARIF.SOWING', frequency: 'WEEKLY', shape: { from: 2.4, to: 3.1, periods: 130, noise: 2.1, decimals: 1 } },
  { code: 'IN.RABI.SOWING', frequency: 'WEEKLY', shape: { from: 1.8, to: 2.4, periods: 130, noise: 1.9, decimals: 1 } },
  { code: 'IN.FOODGRAIN.PRODUCTION', frequency: 'ANNUAL', shape: { from: 297.5, to: 354.2, periods: 10, noise: 4.1, decimals: 1 } },
  { code: 'IN.MSP.WHEAT', frequency: 'ANNUAL', shape: { from: 1_925, to: 2_585, periods: 10, noise: 12, decimals: 0 } },
  { code: 'IN.MSP.RICE', frequency: 'ANNUAL', shape: { from: 1_868, to: 2_460, periods: 10, noise: 10, decimals: 0 } },
  { code: 'IN.FERTILISER.SALES', frequency: 'MONTHLY', shape: { from: 4.62, to: 5.14, periods: 42, noise: 0.72, seasonal: 1.6, min: 1.8, decimals: 2 } },
  { code: 'IN.TRACTOR.SALES', frequency: 'MONTHLY', shape: { from: 68.4, to: 82.6, periods: 42, noise: 9.4, seasonal: 16, min: 32, decimals: 1 } },

  // Energy ----------------------------------------------------------------
  { code: 'IN.POWER.GENERATION', frequency: 'MONTHLY', shape: { from: 134.2, to: 154.6, periods: 42, noise: 4.2, seasonal: 14.6, decimals: 1 } },
  { code: 'IN.POWER.PEAK.DEMAND', frequency: 'MONTHLY', shape: { from: 212_000, to: 254_000, periods: 42, noise: 6_800, seasonal: 21_000, decimals: 0 } },
  { code: 'IN.RENEWABLE.CAPACITY', frequency: 'MONTHLY', shape: { from: 178_000, to: 268_000, periods: 42, noise: 1_400, decimals: 0 } },
  { code: 'IN.COAL.PRODUCTION', frequency: 'MONTHLY', shape: { from: 76.4, to: 88.2, periods: 42, noise: 4.6, seasonal: 12.4, decimals: 1 } },
  { code: 'IN.CRUDE.IMPORT.VOLUME', frequency: 'MONTHLY', shape: { from: 19.4, to: 21.2, periods: 42, noise: 0.94, decimals: 2 } },
  { code: 'IN.PETROL.CONSUMPTION', frequency: 'MONTHLY', shape: { from: 3.02, to: 3.68, periods: 42, noise: 0.14, seasonal: 0.18, decimals: 2 } },
  { code: 'IN.DIESEL.CONSUMPTION', frequency: 'MONTHLY', shape: { from: 7.24, to: 7.96, periods: 42, noise: 0.32, seasonal: 0.42, decimals: 2 } },
  { code: 'IN.CRUDE.BASKET', frequency: 'DAILY', shape: { from: 78.4, to: 71.6, periods: 620, noise: 1.1, min: 58, max: 96, decimals: 2 } },
  { code: 'GLOBAL.OIL.BRENT', frequency: 'DAILY', shape: { from: 79.2, to: 72.4, periods: 620, noise: 1.15, min: 58, max: 97, decimals: 2 } },
  { code: 'GLOBAL.GOLD.USD', frequency: 'DAILY', shape: { from: 2_060, to: 3_420, periods: 620, noise: 22, decimals: 2 } },
  { code: 'GLOBAL.COPPER', frequency: 'DAILY', shape: { from: 3.86, to: 4.62, periods: 620, noise: 0.055, decimals: 3 } },
  { code: 'GLOBAL.BALTIC.DRY', frequency: 'DAILY', shape: { from: 1_420, to: 1_680, periods: 620, noise: 74, min: 620, max: 3_400, decimals: 0 } },
  { code: 'GLOBAL.PMI.MANUFACTURING', frequency: 'MONTHLY', shape: { from: 50.0, to: 51.4, periods: 30, noise: 0.42, decimals: 1 } },

  // Growth / annual long-run ----------------------------------------------
  { code: 'IN.GDP.NOMINAL.USD', frequency: 'ANNUAL', shape: { from: 2_295, to: 4_340, periods: 12, noise: 28, decimals: 0 } },
  { code: 'IN.GDP.NOMINAL.INR', frequency: 'ANNUAL', shape: { from: 153.9, to: 357.4, periods: 12, noise: 1.4, decimals: 1 } },
  { code: 'IN.GDP.NOMINAL.GROWTH', frequency: 'QUARTERLY', shape: { from: 11.4, to: 9.2, periods: 20, noise: 1.2, decimals: 1 } },
  { code: 'IN.GDP.PERCAPITA.USD', frequency: 'ANNUAL', shape: { from: 1_732, to: 2_940, periods: 12, noise: 18, decimals: 0 } },
  { code: 'IN.GDP.DEFLATOR', frequency: 'ANNUAL', shape: { from: 3.8, to: 2.4, periods: 12, noise: 1.4, decimals: 1 } },
  { code: 'IN.GFCF.PCT.GDP', frequency: 'ANNUAL', shape: { from: 28.2, to: 31.4, periods: 12, noise: 0.5, decimals: 1 } },
  { code: 'IN.GROSS.SAVINGS.PCT.GDP', frequency: 'ANNUAL', shape: { from: 30.1, to: 30.8, periods: 12, noise: 0.6, decimals: 1 } },

  // Inflation detail ------------------------------------------------------
  { code: 'IN.CPI.HEADLINE.INDEX', frequency: 'MONTHLY', shape: { from: 176.4, to: 202.6, periods: 42, noise: 0.35, decimals: 1 } },
  { code: 'IN.CPI.RURAL.YOY', frequency: 'MONTHLY', shape: { from: 5.4, to: 3.4, periods: 42, noise: 0.62, min: -1, max: 8, decimals: 2 } },
  { code: 'IN.CPI.URBAN.YOY', frequency: 'MONTHLY', shape: { from: 4.9, to: 3.8, periods: 42, noise: 0.58, min: -1, max: 8, decimals: 2 } },
  { code: 'IN.CPI.HOUSING.YOY', frequency: 'MONTHLY', shape: { from: 3.6, to: 3.2, periods: 42, noise: 0.18, decimals: 2 } },
  { code: 'IN.CPI.HEALTH.YOY', frequency: 'MONTHLY', shape: { from: 5.2, to: 4.4, periods: 42, noise: 0.22, decimals: 2 } },
  { code: 'IN.CPI.EDUCATION.YOY', frequency: 'MONTHLY', shape: { from: 4.4, to: 4.1, periods: 42, noise: 0.2, decimals: 2 } },
  { code: 'IN.CPI.TRANSPORT.YOY', frequency: 'MONTHLY', shape: { from: 2.4, to: 3.1, periods: 42, noise: 0.72, decimals: 2 } },
  { code: 'IN.WPI.FOOD.YOY', frequency: 'MONTHLY', shape: { from: 6.4, to: 1.2, periods: 42, noise: 2.1, min: -8, max: 14, decimals: 2 } },
  { code: 'IN.WPI.FUEL.YOY', frequency: 'MONTHLY', shape: { from: -1.2, to: 1.8, periods: 42, noise: 2.4, min: -12, max: 12, decimals: 2 } },
  { code: 'IN.INFLATION.EXPECTATIONS', frequency: 'QUARTERLY', shape: { from: 10.1, to: 8.4, periods: 16, noise: 0.34, decimals: 1 } },
];

export const BASELINE_SERIES: BaselineSeries[] = [...explicit, ...generated];

export const BASELINE_BY_CODE = new Map(BASELINE_SERIES.map((s) => [s.code, s]));

// ---------------------------------------------------------------------------
// Expansion
// ---------------------------------------------------------------------------

/** Deterministic PRNG (mulberry32) so generated series are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashCode(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Step a date back by `n` periods of the given frequency. */
function stepBack(date: Date, frequency: BaselineFrequency, n: number): Date {
  const d = new Date(date.getTime());
  switch (frequency) {
    case 'ANNUAL':
      d.setUTCFullYear(d.getUTCFullYear() - n);
      break;
    case 'SEMI_ANNUAL':
      d.setUTCMonth(d.getUTCMonth() - 6 * n);
      break;
    case 'QUARTERLY':
      d.setUTCMonth(d.getUTCMonth() - 3 * n);
      break;
    case 'MONTHLY':
      d.setUTCMonth(d.getUTCMonth() - n);
      break;
    case 'FORTNIGHTLY':
      d.setUTCDate(d.getUTCDate() - 14 * n);
      break;
    case 'WEEKLY':
      d.setUTCDate(d.getUTCDate() - 7 * n);
      break;
    default:
      d.setUTCDate(d.getUTCDate() - n);
  }
  return d;
}

/** Step forward, snapping month-based frequencies to period end. */
function stepForward(date: Date, frequency: BaselineFrequency, n: number): Date {
  const d = new Date(date.getTime());
  switch (frequency) {
    case 'ANNUAL':
      return new Date(Date.UTC(d.getUTCFullYear() + n, d.getUTCMonth() + 1, 0));
    case 'SEMI_ANNUAL':
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 6 * n + 1, 0));
    case 'QUARTERLY':
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3 * n + 1, 0));
    case 'MONTHLY':
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0));
    case 'FORTNIGHTLY':
      d.setUTCDate(d.getUTCDate() + 14 * n);
      return d;
    case 'WEEKLY':
      d.setUTCDate(d.getUTCDate() + 7 * n);
      return d;
    default:
      d.setUTCDate(d.getUTCDate() + n);
      return d;
  }
}

/** Skip Saturdays and Sundays for daily market series. */
function nextBusinessDay(date: Date): Date {
  const d = new Date(date.getTime());
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d;
}

export interface ExpandedPoint {
  date: string;
  value: number;
}

/**
 * Materialise a baseline entry into dated observations.
 *
 * Explicit `values` run forward from `start`; `points` pass through; `shape`
 * generates a seeded random walk that interpolates `from` → `to`, ending at
 * `BASELINE_AS_OF`.
 */
export function expandBaseline(series: BaselineSeries, asOf = BASELINE_AS_OF): ExpandedPoint[] {
  if (series.points) {
    return series.points
      .map(([date, value]) => ({ date, value }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  if (series.values && series.start) {
    let cursor = new Date(`${series.start}T00:00:00.000Z`);
    const out: ExpandedPoint[] = [];
    for (let i = 0; i < series.values.length; i += 1) {
      out.push({ date: cursor.toISOString().slice(0, 10), value: series.values[i] });
      cursor =
        series.frequency === 'DAILY'
          ? nextBusinessDay(cursor)
          : stepForward(new Date(`${series.start}T00:00:00.000Z`), series.frequency, i + 1);
    }
    return out;
  }

  const shape = series.shape;
  if (!shape) return [];

  const rand = mulberry32(hashCode(series.code));
  const end = new Date(`${asOf}T00:00:00.000Z`);
  const decimals = shape.decimals ?? 2;

  // Build the date grid backwards from the anchor, then walk it forwards.
  const dates: Date[] = [];
  let cursor = end;
  if (series.frequency === 'DAILY') {
    while (cursor.getUTCDay() === 0 || cursor.getUTCDay() === 6) {
      cursor = new Date(cursor.getTime() - 86_400_000);
    }
  }
  for (let i = 0; i < shape.periods; i += 1) {
    dates.unshift(cursor);
    if (series.frequency === 'DAILY') {
      let prev = new Date(cursor.getTime() - 86_400_000);
      while (prev.getUTCDay() === 0 || prev.getUTCDay() === 6) {
        prev = new Date(prev.getTime() - 86_400_000);
      }
      cursor = prev;
    } else {
      cursor = stepBack(cursor, series.frequency, 1);
    }
  }

  // Ornstein-Uhlenbeck-ish walk: noise accumulates but is pulled back to the
  // deterministic trend, so generated history wanders without drifting away.
  const out: ExpandedPoint[] = [];
  let deviation = 0;
  for (let i = 0; i < dates.length; i += 1) {
    const t = dates.length === 1 ? 1 : i / (dates.length - 1);
    const trend = shape.from + (shape.to - shape.from) * t;
    deviation = deviation * 0.86 + (rand() * 2 - 1) * shape.noise;
    const season = shape.seasonal
      ? shape.seasonal * Math.sin((2 * Math.PI * dates[i].getUTCMonth()) / 12)
      : 0;
    let value = trend + deviation + season;
    if (shape.min !== undefined) value = Math.max(value, shape.min);
    if (shape.max !== undefined) value = Math.min(value, shape.max);
    out.push({
      date: dates[i].toISOString().slice(0, 10),
      value: Number(value.toFixed(decimals)),
    });
  }
  return out;
}
