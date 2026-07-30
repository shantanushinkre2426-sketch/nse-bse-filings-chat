import { env, features } from '@/lib/env';

import { fetchJson } from '../http';
import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type SeriesUpdate } from '../types';

/**
 * FRED (St. Louis Fed).
 *
 * Owns the Global Monitor section — the policy rates, US prints and commodity
 * benchmarks that set the external backdrop for Indian assets — plus a handful
 * of India series that FRED mirrors from the OECD and IMF.
 *
 * Requires a free API key. Without one the connector reports itself disabled
 * and the global panels fall back to the bundled baseline.
 */

const BASE = 'https://api.stlouisfed.org/fred/series/observations';

const SERIES: Record<string, { fred: string; scale?: number }> = {
  // United States
  'US.FEDFUNDS': { fred: 'DFEDTARU' },
  'US.CPI.YOY': { fred: 'CPIAUCSL' }, // level; transformed to YoY downstream
  'US.CORE.CPI': { fred: 'CPILFESL' },
  'US.UNEMPLOYMENT': { fred: 'UNRATE' },
  'US.NFP': { fred: 'PAYEMS', scale: 1e-3 }, // thousands → millions
  'US.10Y': { fred: 'DGS10' },
  'US.2Y': { fred: 'DGS2' },
  'US.REAL.10Y': { fred: 'DFII10' },
  'US.GDP.GROWTH': { fred: 'A191RL1Q225SBEA' },

  // Global policy
  'EU.ECB.DEPO': { fred: 'ECBDFR' },
  'UK.BOE.RATE': { fred: 'IUDSOIA' },
  'JP.BOJ.RATE': { fred: 'IRSTCI01JPM156N' },

  // Commodities and the dollar
  'GLOBAL.OIL.BRENT': { fred: 'DCOILBRENTEU' },
  'GLOBAL.OIL.WTI': { fred: 'DCOILWTICO' },
  'GLOBAL.GOLD.USD': { fred: 'IQ12260' },
  'GLOBAL.DXY': { fred: 'DTWEXBGS' },
  'GLOBAL.COPPER': { fred: 'PCOPPUSDM' },
  'GLOBAL.NATGAS': { fred: 'DHHNGSP' },

  // India series mirrored on FRED
  'IN.USDINR': { fred: 'DEXINUS' },
  'IN.CPI.HEADLINE.INDEX': { fred: 'INDCPIALLMINMEI' },
  'IN.IIP.INDEX': { fred: 'INDPROINDMISMEI' },
  'CN.GDP.GROWTH': { fred: 'CHNGDPNQDSMEI' },
};

interface FredResponse {
  observations: { date: string; value: string }[];
}

export const fredConnector: Connector = {
  code: 'fred',
  name: 'Federal Reserve Economic Data',
  sourceCode: 'FRED',
  intervalMinutes: 60 * 6,
  requiresKey: true,
  fallbacks: ['stooq', 'baseline'],

  isEnabled: () => features().fred,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const apiKey = env().FRED_API_KEY;
    if (!apiKey) return { series: [], warnings: ['FRED_API_KEY not configured'] };

    const codes = Object.keys(SERIES).filter((c) => !ctx.only || ctx.only.includes(c));
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    const observationStart = ctx.full
      ? '1990-01-01'
      : (ctx.since ?? new Date(Date.now() - 400 * 86_400_000)).toISOString().slice(0, 10);

    for (const code of codes) {
      const spec = SERIES[code];
      try {
        const payload = await fetchJson<FredResponse>(BASE, {
          searchParams: {
            series_id: spec.fred,
            api_key: apiKey,
            file_type: 'json',
            observation_start: observationStart,
          },
          minIntervalMs: 200,
        });

        const points = normalisePoints(
          payload.observations
            // FRED encodes missing observations as ".".
            .filter((o) => o.value !== '.' && o.value !== '')
            .map((o) => ({ date: o.date, value: Number(o.value) * (spec.scale ?? 1) })),
        );

        if (points.length === 0) {
          warnings.push(`${code}: no observations in window`);
          continue;
        }
        series.push({ indicatorCode: code, points, resolvedVia: 'fred' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
        ctx.logger.warn({ code, err: (err as Error).message }, 'fred series failed');
      }
    }

    return { series, warnings };
  },
};
