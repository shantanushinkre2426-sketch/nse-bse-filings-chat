import { isOffline } from '@/lib/env';

import { HttpError } from '../http';
import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type SeriesUpdate } from '../types';

/**
 * NSE India public endpoints.
 *
 * NSE's JSON APIs are unauthenticated but cookie-gated: the first request to
 * `nseindia.com` sets `nsit`/`nseappid`, and every subsequent API call must
 * echo them plus a matching `Referer`. This connector maintains that session
 * itself, refreshing it when the exchange invalidates it (which it does often,
 * hence the 401/403 → re-prime path).
 *
 * Coverage: cash-market FII/DII flows, advance-decline breadth and index
 * valuation ratios — the numbers desks look at before the open.
 */

const ORIGIN = 'https://www.nseindia.com';

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: `${ORIGIN}/`,
};

/** Cookie jar for the current exchange session. */
let cookieHeader: string | null = null;
let primedAt = 0;
const SESSION_TTL_MS = 10 * 60 * 1000;

async function prime(): Promise<void> {
  const response = await fetch(ORIGIN, { headers: BROWSER_HEADERS, cache: 'no-store' });
  const raw = response.headers.getSetCookie?.() ?? [];
  const jar = raw.map((c) => c.split(';')[0]).filter(Boolean);
  if (jar.length === 0) throw new Error('NSE did not issue a session cookie');
  cookieHeader = jar.join('; ');
  primedAt = Date.now();
}

async function nseGet<T>(path: string): Promise<T> {
  if (isOffline()) throw new Error('ETL_OFFLINE is set');
  if (!cookieHeader || Date.now() - primedAt > SESSION_TTL_MS) await prime();

  const call = async (): Promise<Response> =>
    fetch(`${ORIGIN}${path}`, {
      headers: { ...BROWSER_HEADERS, Cookie: cookieHeader! },
      cache: 'no-store',
    });

  let response = await call();
  if (response.status === 401 || response.status === 403) {
    // Session rejected — re-prime once, then give up so the pipeline can fall back.
    await prime();
    response = await call();
  }
  if (!response.ok) {
    throw new HttpError(`NSE ${response.status} for ${path}`, response.status, `${ORIGIN}${path}`);
  }
  return (await response.json()) as T;
}

interface FiiDiiRow {
  category: string;
  date: string;
  buyValue: string | number;
  sellValue: string | number;
  netValue: string | number;
}

interface IndexResponse {
  data?: { index?: string; indexSymbol?: string; pe?: string; pb?: string; dy?: string; advances?: number; declines?: number }[];
}

/** NSE returns "1,234.56" and "-" — normalise both. */
function toNumber(value: string | number | undefined): number {
  if (typeof value === 'number') return value;
  if (!value) return NaN;
  return Number(String(value).replace(/[,\s]/g, ''));
}

/** NSE dates arrive as `DD-Mon-YYYY`. */
function toIsoDate(value: string): string {
  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(value.trim());
  if (!m) return value.slice(0, 10);
  return `${m[3]}-${months[m[2].toLowerCase()] ?? '01'}-${m[1].padStart(2, '0')}`;
}

export const nseConnector: Connector = {
  code: 'nse',
  name: 'National Stock Exchange of India',
  sourceCode: 'NSE',
  intervalMinutes: 30,
  fallbacks: ['baseline'],

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    const want = (code: string) => !ctx.only || ctx.only.includes(code);

    // --- Institutional flows -------------------------------------------------
    if (want('IN.FII.NET') || want('IN.DII.NET')) {
      try {
        const rows = await nseGet<FiiDiiRow[]>('/api/fiidiiTradeReact');
        const fii = rows.filter((r) => /FII|FPI/i.test(r.category));
        const dii = rows.filter((r) => /DII/i.test(r.category));

        if (fii.length && want('IN.FII.NET')) {
          series.push({
            indicatorCode: 'IN.FII.NET',
            points: normalisePoints(
              fii.map((r) => ({ date: toIsoDate(r.date), value: toNumber(r.netValue) })),
            ),
            resolvedVia: 'nse',
          });
        }
        if (dii.length && want('IN.DII.NET')) {
          series.push({
            indicatorCode: 'IN.DII.NET',
            points: normalisePoints(
              dii.map((r) => ({ date: toIsoDate(r.date), value: toNumber(r.netValue) })),
            ),
            resolvedVia: 'nse',
          });
        }
      } catch (err) {
        warnings.push(`FII/DII flows: ${(err as Error).message}`);
      }
    }

    // --- Valuation and breadth ----------------------------------------------
    if (want('IN.NIFTY.PE') || want('IN.NIFTY.PB') || want('IN.NIFTY.DIVYIELD')) {
      try {
        const payload = await nseGet<IndexResponse>('/api/allIndices');
        const nifty = payload.data?.find(
          (d) => d.indexSymbol === 'NIFTY 50' || d.index === 'NIFTY 50',
        );
        const today = new Date().toISOString().slice(0, 10);
        const push = (code: string, raw: string | undefined) => {
          const value = toNumber(raw);
          if (want(code) && Number.isFinite(value)) {
            series.push({ indicatorCode: code, points: [{ date: today, value }], resolvedVia: 'nse' });
          }
        };
        push('IN.NIFTY.PE', nifty?.pe);
        push('IN.NIFTY.PB', nifty?.pb);
        push('IN.NIFTY.DIVYIELD', nifty?.dy);

        const advances = payload.data?.reduce((acc, d) => acc + (d.advances ?? 0), 0) ?? 0;
        const declines = payload.data?.reduce((acc, d) => acc + (d.declines ?? 0), 0) ?? 0;
        if (want('IN.MARKET.BREADTH') && advances + declines > 0) {
          series.push({
            indicatorCode: 'IN.MARKET.BREADTH',
            points: [{ date: today, value: advances / Math.max(declines, 1) }],
            resolvedVia: 'nse',
          });
        }
      } catch (err) {
        warnings.push(`index valuation: ${(err as Error).message}`);
      }
    }

    if (series.length === 0 && warnings.length > 0) {
      ctx.logger.warn({ warnings }, 'NSE connector produced no series');
    }
    return { series, warnings };
  },
};
