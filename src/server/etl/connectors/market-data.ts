import { env, features } from '@/lib/env';

import { fetchJson, fetchText, parseCsv } from '../http';
import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type RawPoint, type SeriesUpdate } from '../types';

/**
 * Market data connectors.
 *
 * Three providers cover the same surface with decreasing preference:
 *   1. Yahoo Finance chart API — intraday-ish, no key, best index coverage.
 *   2. Stooq CSV — no key, end-of-day, extremely reliable, good FX/commodities.
 *   3. Alpha Vantage — keyed, used when the first two are blocked.
 *
 * The pipeline walks that chain per series, so a Yahoo outage silently degrades
 * to Stooq rather than leaving the Markets board blank.
 */

// ---------------------------------------------------------------------------
// Yahoo Finance
// ---------------------------------------------------------------------------

const YAHOO_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';

const YAHOO_SYMBOLS: Record<string, string> = {
  'IN.NIFTY50': '^NSEI',
  'IN.SENSEX': '^BSESN',
  'IN.BANKNIFTY': '^NSEBANK',
  'IN.NIFTY.MIDCAP': 'NIFTY_MIDCAP_100.NS',
  'IN.NIFTY.SMALLCAP': '^CNXSC',
  'IN.INDIAVIX': '^INDIAVIX',
  'IN.NIFTY.IT': '^CNXIT',
  'IN.NIFTY.AUTO': '^CNXAUTO',
  'IN.NIFTY.PHARMA': '^CNXPHARMA',
  'IN.NIFTY.FMCG': '^CNXFMCG',
  'IN.NIFTY.METAL': '^CNXMETAL',
  'IN.NIFTY.REALTY': '^CNXREALTY',
  'IN.NIFTY.ENERGY': '^CNXENERGY',
  'IN.NIFTY.PSUBANK': '^CNXPSUBANK',
  'IN.USDINR': 'INR=X',
  'IN.EURINR': 'EURINR=X',
  'IN.GBPINR': 'GBPINR=X',
  'IN.JPYINR': 'JPYINR=X',
  'GLOBAL.DXY': 'DX-Y.NYB',
  'GLOBAL.OIL.BRENT': 'BZ=F',
  'GLOBAL.GOLD.USD': 'GC=F',
  'GLOBAL.COPPER': 'HG=F',
  'US.SP500': '^GSPC',
  'US.10Y': '^TNX',
  'CN.SHANGHAI': '000001.SS',
};

interface YahooChart {
  chart: {
    result?: {
      timestamp?: number[];
      indicators: { quote: { close?: (number | null)[] }[] };
    }[];
    error?: { description: string } | null;
  };
}

async function fetchYahoo(symbol: string, range: string): Promise<RawPoint[]> {
  const payload = await fetchJson<YahooChart>(`${YAHOO_BASE}/${encodeURIComponent(symbol)}`, {
    searchParams: { range, interval: '1d', includePrePost: false },
    minIntervalMs: 400,
    timeoutMs: 15_000,
  });

  const result = payload.chart.result?.[0];
  if (!result?.timestamp) return [];
  const closes = result.indicators.quote[0]?.close ?? [];

  return normalisePoints(
    result.timestamp.map((ts, i) => ({
      date: new Date(ts * 1000).toISOString().slice(0, 10),
      value: closes[i] ?? NaN,
    })),
  );
}

export const yahooConnector: Connector = {
  code: 'yahoo-finance',
  name: 'Yahoo Finance',
  sourceCode: 'YAHOO',
  intervalMinutes: 15,
  fallbacks: ['stooq', 'alpha-vantage', 'baseline'],

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const codes = Object.keys(YAHOO_SYMBOLS).filter((c) => !ctx.only || ctx.only.includes(c));
    const range = ctx.full ? '10y' : '3mo';
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const code of codes) {
      try {
        const points = await fetchYahoo(YAHOO_SYMBOLS[code], range);
        if (points.length === 0) {
          warnings.push(`${code}: empty chart response`);
          continue;
        }
        series.push({ indicatorCode: code, points, resolvedVia: 'yahoo-finance' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
        ctx.logger.warn({ code, err: (err as Error).message }, 'yahoo series failed');
      }
    }
    return { series, warnings };
  },
};

// ---------------------------------------------------------------------------
// Stooq
// ---------------------------------------------------------------------------

const STOOQ_SYMBOLS: Record<string, string> = {
  'IN.NIFTY50': '^nsei',
  'IN.SENSEX': '^snx',
  'IN.USDINR': 'usdinr',
  'IN.EURINR': 'eurinr',
  'IN.GBPINR': 'gbpinr',
  'IN.JPYINR': 'jpyinr',
  'GLOBAL.OIL.BRENT': 'cb.f',
  'GLOBAL.OIL.WTI': 'cl.f',
  'GLOBAL.GOLD.USD': 'xauusd',
  'GLOBAL.SILVER.USD': 'xagusd',
  'GLOBAL.COPPER': 'hg.f',
  'GLOBAL.DXY': 'dx.f',
  'US.SP500': '^spx',
  'CN.SHANGHAI': '^shc',
};

export const stooqConnector: Connector = {
  code: 'stooq',
  name: 'Stooq end-of-day',
  sourceCode: 'STOOQ',
  intervalMinutes: 60,
  fallbacks: ['baseline'],

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const codes = Object.keys(STOOQ_SYMBOLS).filter((c) => !ctx.only || ctx.only.includes(c));
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const code of codes) {
      try {
        const csv = await fetchText('https://stooq.com/q/d/l/', {
          searchParams: { s: STOOQ_SYMBOLS[code], i: 'd' },
          minIntervalMs: 600,
        });
        const rows = parseCsv(csv);
        const header = rows[0]?.map((h) => h.trim().toLowerCase()) ?? [];
        const dateIdx = header.indexOf('date');
        const closeIdx = header.indexOf('close');
        if (dateIdx === -1 || closeIdx === -1) {
          warnings.push(`${code}: unexpected Stooq CSV header`);
          continue;
        }

        const points = normalisePoints(
          rows.slice(1).map((r) => ({ date: r[dateIdx], value: Number(r[closeIdx]) })),
        );
        if (points.length === 0) {
          warnings.push(`${code}: Stooq returned no rows`);
          continue;
        }
        series.push({ indicatorCode: code, points, resolvedVia: 'stooq' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
        ctx.logger.warn({ code, err: (err as Error).message }, 'stooq series failed');
      }
    }
    return { series, warnings };
  },
};

// ---------------------------------------------------------------------------
// Alpha Vantage
// ---------------------------------------------------------------------------

const AV_FX: Record<string, { from: string; to: string }> = {
  'IN.USDINR': { from: 'USD', to: 'INR' },
  'IN.EURINR': { from: 'EUR', to: 'INR' },
  'IN.GBPINR': { from: 'GBP', to: 'INR' },
  'IN.JPYINR': { from: 'JPY', to: 'INR' },
};

interface AvFxResponse {
  'Time Series FX (Daily)'?: Record<string, { '4. close': string }>;
  Note?: string;
  'Error Message'?: string;
}

export const alphaVantageConnector: Connector = {
  code: 'alpha-vantage',
  name: 'Alpha Vantage',
  sourceCode: 'ALPHA_VANTAGE',
  intervalMinutes: 60 * 4,
  requiresKey: true,
  fallbacks: ['baseline'],

  isEnabled: () => features().alphaVantage,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const apiKey = env().ALPHA_VANTAGE_API_KEY;
    if (!apiKey) return { series: [], warnings: ['ALPHA_VANTAGE_API_KEY not configured'] };

    const codes = Object.keys(AV_FX).filter((c) => !ctx.only || ctx.only.includes(c));
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const code of codes) {
      const pair = AV_FX[code];
      try {
        const payload = await fetchJson<AvFxResponse>('https://www.alphavantage.co/query', {
          searchParams: {
            function: 'FX_DAILY',
            from_symbol: pair.from,
            to_symbol: pair.to,
            outputsize: ctx.full ? 'full' : 'compact',
            apikey: apiKey,
          },
          // The free tier allows five calls a minute; stay well inside it.
          minIntervalMs: 13_000,
        });

        if (payload.Note || payload['Error Message']) {
          warnings.push(`${code}: ${payload.Note ?? payload['Error Message']}`);
          continue;
        }

        const table = payload['Time Series FX (Daily)'] ?? {};
        const points = normalisePoints(
          Object.entries(table).map(([date, row]) => ({ date, value: Number(row['4. close']) })),
        );
        if (points.length) series.push({ indicatorCode: code, points, resolvedVia: 'alpha-vantage' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
      }
    }
    return { series, warnings };
  },
};
