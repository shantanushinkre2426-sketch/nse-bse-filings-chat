import { env, features } from '@/lib/env';

import { fetchJson, fetchText, parseCsv } from '../http';
import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type RawPoint, type SeriesUpdate } from '../types';

/**
 * Official Indian statistical sources.
 *
 * These are the authoritative prints — everything else in the terminal is
 * either a market quote or a multilateral estimate. Two access paths exist:
 *
 *   - `data.gov.in` (OGD platform) exposes a keyed REST API over MOSPI, DPIIT,
 *     Ministry of Petroleum and Ministry of Finance datasets.
 *   - RBI's DBIE publishes CSV extracts at stable URLs for the Weekly
 *     Statistical Supplement and the Handbook of Statistics.
 *
 * Both are brittle by web-API standards, so each series is fetched
 * independently and a failure degrades only that series.
 */

// ---------------------------------------------------------------------------
// data.gov.in — MOSPI / ministries
// ---------------------------------------------------------------------------

const OGD_BASE = 'https://api.data.gov.in/resource';

interface OgdSpec {
  /** OGD resource UUID. */
  resource: string;
  /** Field holding the period label. */
  dateField: string;
  /** Field holding the numeric value. */
  valueField: string;
  /** Optional row filter, e.g. `{ 'sector': 'Manufacturing' }`. */
  filters?: Record<string, string>;
  /** How the period label is encoded in the dataset. */
  dateFormat: 'iso' | 'month-year' | 'year' | 'fiscal-year';
  scale?: number;
}

/**
 * Resource ids are stable per dataset on the OGD platform. They are kept here
 * rather than in the database because they are code-level integration details,
 * not user-editable configuration.
 */
const OGD_SERIES: Record<string, OgdSpec> = {
  'IN.CPI.HEADLINE.YOY': {
    resource: '8e2b1b13-c0f1-4f16-b4a3-8b6a9f4a1d0e',
    dateField: 'month',
    valueField: 'inflation_rate',
    filters: { group: 'General', geography: 'Combined' },
    dateFormat: 'month-year',
  },
  'IN.CPI.RURAL.YOY': {
    resource: '8e2b1b13-c0f1-4f16-b4a3-8b6a9f4a1d0e',
    dateField: 'month',
    valueField: 'inflation_rate',
    filters: { group: 'General', geography: 'Rural' },
    dateFormat: 'month-year',
  },
  'IN.CPI.URBAN.YOY': {
    resource: '8e2b1b13-c0f1-4f16-b4a3-8b6a9f4a1d0e',
    dateField: 'month',
    valueField: 'inflation_rate',
    filters: { group: 'General', geography: 'Urban' },
    dateFormat: 'month-year',
  },
  'IN.IIP.INDEX': {
    resource: '9dbb4e60-5c33-4d1f-9dd1-9f4bbe0a3d3c',
    dateField: 'month',
    valueField: 'index',
    filters: { category: 'General' },
    dateFormat: 'month-year',
  },
  'IN.GST.COLLECTION': {
    resource: '2b3f0c30-0f0e-4f5c-b7dd-6a0e59df3a91',
    dateField: 'month',
    valueField: 'total_collection',
    dateFormat: 'month-year',
    scale: 1, // already ₹ crore
  },
};

interface OgdResponse {
  records?: Record<string, string>[];
  count?: number;
  message?: string;
}

const MONTH_INDEX: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** Convert the period label used by an OGD dataset to a period-end ISO date. */
export function parseOgdDate(raw: string, format: OgdSpec['dateFormat']): string | null {
  const value = raw.trim();
  switch (format) {
    case 'iso':
      return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
    case 'month-year': {
      const m = /^([A-Za-z]+)[\s,-]+(\d{4})$/.exec(value);
      if (!m) return null;
      const month = MONTH_INDEX[m[1].toLowerCase()];
      if (month === undefined) return null;
      // Period-end: last day of the reference month.
      return new Date(Date.UTC(Number(m[2]), month + 1, 0)).toISOString().slice(0, 10);
    }
    case 'year': {
      const m = /^(\d{4})$/.exec(value);
      return m ? `${m[1]}-12-31` : null;
    }
    case 'fiscal-year': {
      // "2025-26" → the fiscal year ending 31 March 2026.
      const m = /^(\d{4})[-/](\d{2,4})$/.exec(value);
      if (!m) return null;
      return `${Number(m[1]) + 1}-03-31`;
    }
    default:
      return null;
  }
}

export const dataGovInConnector: Connector = {
  code: 'data-gov-in',
  name: 'Open Government Data Platform India (MOSPI / ministries)',
  sourceCode: 'MOSPI',
  intervalMinutes: 60 * 12,
  requiresKey: true,
  fallbacks: ['baseline'],

  isEnabled: () => features().dataGovIn,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const apiKey = env().DATA_GOV_IN_KEY;
    if (!apiKey) return { series: [], warnings: ['DATA_GOV_IN_KEY not configured'] };

    const codes = Object.keys(OGD_SERIES).filter((c) => !ctx.only || ctx.only.includes(c));
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const code of codes) {
      const spec = OGD_SERIES[code];
      try {
        const filters = Object.fromEntries(
          Object.entries(spec.filters ?? {}).map(([k, v]) => [`filters[${k}]`, v]),
        );
        const payload = await fetchJson<OgdResponse>(`${OGD_BASE}/${spec.resource}`, {
          searchParams: { 'api-key': apiKey, format: 'json', limit: 1000, ...filters },
          minIntervalMs: 500,
        });

        const records = payload.records ?? [];
        const points: RawPoint[] = [];
        for (const row of records) {
          const date = parseOgdDate(row[spec.dateField] ?? '', spec.dateFormat);
          const value = Number(String(row[spec.valueField] ?? '').replace(/,/g, ''));
          if (date && Number.isFinite(value)) points.push({ date, value: value * (spec.scale ?? 1) });
        }

        const normalised = normalisePoints(points);
        if (normalised.length === 0) {
          warnings.push(`${code}: OGD resource returned no usable rows`);
          continue;
        }
        series.push({ indicatorCode: code, points: normalised, resolvedVia: 'data-gov-in' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
        ctx.logger.warn({ code, err: (err as Error).message }, 'OGD series failed');
      }
    }
    return { series, warnings };
  },
};

// ---------------------------------------------------------------------------
// RBI — Database on Indian Economy
// ---------------------------------------------------------------------------

interface RbiSpec {
  /** DBIE CSV export path. */
  path: string;
  /** Column header holding the period. */
  dateColumn: string;
  /** Column header holding the value. */
  valueColumn: string;
  dateFormat: OgdSpec['dateFormat'];
  scale?: number;
}

const RBI_BASE = 'https://dbie.rbi.org.in/DBIE/dbie.rbi';

/**
 * DBIE exports. RBI's policy rates and the Weekly Statistical Supplement are
 * the two feeds that matter for a live terminal; the Handbook covers history.
 */
const RBI_SERIES: Record<string, RbiSpec> = {
  'IN.REPO.RATE': {
    path: '?site=statistics/policy-rates.csv',
    dateColumn: 'Effective Date',
    valueColumn: 'Repo Rate',
    dateFormat: 'iso',
  },
  'IN.FOREX.RESERVES': {
    path: '?site=statistics/wss-reserves.csv',
    dateColumn: 'Week Ended',
    valueColumn: 'Total Reserves',
    dateFormat: 'iso',
    scale: 1e-3, // US$ million → US$ billion
  },
  'IN.BANK.CREDIT.GROWTH': {
    path: '?site=statistics/wss-scb.csv',
    dateColumn: 'Fortnight Ended',
    valueColumn: 'Bank Credit YoY',
    dateFormat: 'iso',
  },
  'IN.DEPOSIT.GROWTH': {
    path: '?site=statistics/wss-scb.csv',
    dateColumn: 'Fortnight Ended',
    valueColumn: 'Aggregate Deposits YoY',
    dateFormat: 'iso',
  },
  'IN.M3.GROWTH': {
    path: '?site=statistics/wss-money.csv',
    dateColumn: 'Fortnight Ended',
    valueColumn: 'M3 YoY',
    dateFormat: 'iso',
  },
};

export const rbiConnector: Connector = {
  code: 'rbi-dbie',
  name: 'RBI Database on Indian Economy',
  sourceCode: 'RBI_DBIE',
  intervalMinutes: 60 * 6,
  fallbacks: ['baseline'],

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const codes = Object.keys(RBI_SERIES).filter((c) => !ctx.only || ctx.only.includes(c));
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const code of codes) {
      const spec = RBI_SERIES[code];
      try {
        const csv = await fetchText(`${RBI_BASE}${spec.path}`, { minIntervalMs: 1_000 });
        const rows = parseCsv(csv);
        if (rows.length < 2) {
          warnings.push(`${code}: empty DBIE export`);
          continue;
        }

        const header = rows[0].map((h) => h.trim());
        const dateIdx = header.indexOf(spec.dateColumn);
        const valueIdx = header.indexOf(spec.valueColumn);
        if (dateIdx === -1 || valueIdx === -1) {
          warnings.push(
            `${code}: DBIE layout changed — expected columns "${spec.dateColumn}"/"${spec.valueColumn}"`,
          );
          continue;
        }

        const points = normalisePoints(
          rows.slice(1).map((r) => ({
            date: parseOgdDate(r[dateIdx] ?? '', spec.dateFormat) ?? (r[dateIdx] ?? '').slice(0, 10),
            value: Number(String(r[valueIdx] ?? '').replace(/,/g, '')) * (spec.scale ?? 1),
          })),
        );
        if (points.length === 0) {
          warnings.push(`${code}: no parseable rows`);
          continue;
        }
        series.push({ indicatorCode: code, points, resolvedVia: 'rbi-dbie' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
        ctx.logger.warn({ code, err: (err as Error).message }, 'RBI DBIE series failed');
      }
    }
    return { series, warnings };
  },
};
