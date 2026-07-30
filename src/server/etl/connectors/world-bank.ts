import { fetchJson } from '../http';
import { normalisePoints, type Connector, type ConnectorContext, type ConnectorResult, type SeriesUpdate } from '../types';

/**
 * World Bank Open Data (https://api.worldbank.org/v2).
 *
 * No key, generous rate limits, and the authoritative long-run annual history
 * for India's national accounts, external debt and demographics. It lags the
 * NSO by six to nine months, so it backfills the deep history while MOSPI/RBI
 * connectors own the recent prints.
 */

const BASE = 'https://api.worldbank.org/v2/country/IND/indicator';

/** Catalogue indicator code → World Bank series id, with an optional rescale. */
const SERIES: Record<string, { wb: string; scale?: number }> = {
  'IN.GDP.NOMINAL.USD': { wb: 'NY.GDP.MKTP.CD', scale: 1e-9 }, // USD → USD bn
  'IN.GDP.REAL.GROWTH': { wb: 'NY.GDP.MKTP.KD.ZG' },
  'IN.GDP.PERCAPITA.USD': { wb: 'NY.GDP.PCAP.CD' },
  'IN.GDP.DEFLATOR': { wb: 'NY.GDP.DEFL.ZS' },
  'IN.GFCF.PCT.GDP': { wb: 'NE.GDI.FTOT.ZS' },
  'IN.CONSUMPTION.PRIVATE.PCT.GDP': { wb: 'NE.CON.PRVT.ZS' },
  'IN.CONSUMPTION.GOVT.PCT.GDP': { wb: 'NE.CON.GOVT.ZS' },
  'IN.EXPORTS.PCT.GDP': { wb: 'NE.EXP.GNFS.ZS' },
  'IN.IMPORTS.PCT.GDP': { wb: 'NE.IMP.GNFS.ZS' },
  'IN.CAD.PCT.GDP': { wb: 'BN.CAB.XOKA.GD.ZS' },
  'IN.EXTDEBT.USD': { wb: 'DT.DOD.DECT.CD', scale: 1e-9 },
  'IN.FDI.NET.USD': { wb: 'BX.KLT.DINV.CD.WD', scale: 1e-9 },
  'IN.UNEMPLOYMENT.ILO': { wb: 'SL.UEM.TOTL.ZS' },
  'IN.LFPR.ILO': { wb: 'SL.TLF.CACT.ZS' },
  'IN.POPULATION': { wb: 'SP.POP.TOTL', scale: 1e-6 }, // → millions
  'IN.GNI.PERCAPITA.USD': { wb: 'NY.GNP.PCAP.CD' },
  'IN.MANUFACTURING.PCT.GDP': { wb: 'NV.IND.MANF.ZS' },
  'IN.AGRICULTURE.PCT.GDP': { wb: 'NV.AGR.TOTL.ZS' },
  'IN.SERVICES.PCT.GDP': { wb: 'NV.SRV.TOTL.ZS' },
  'IN.GROSS.SAVINGS.PCT.GDP': { wb: 'NY.GNS.ICTR.ZS' },
};

interface WbObservation {
  date: string;
  value: number | null;
}

type WbResponse = [{ page: number; pages: number } | null, WbObservation[] | null];

export const worldBankConnector: Connector = {
  code: 'world-bank',
  name: 'World Bank Open Data',
  sourceCode: 'WORLD_BANK',
  intervalMinutes: 60 * 24, // annual data; a daily poll is already generous
  offlineCapable: false,

  isEnabled: () => true,

  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const codes = Object.keys(SERIES).filter((c) => !ctx.only || ctx.only.includes(c));
    const series: SeriesUpdate[] = [];
    const warnings: string[] = [];

    for (const code of codes) {
      const spec = SERIES[code];
      try {
        const payload = await fetchJson<WbResponse>(`${BASE}/${spec.wb}`, {
          searchParams: { format: 'json', per_page: 200 },
          minIntervalMs: 300,
        });

        const rows = payload[1] ?? [];
        const points = normalisePoints(
          rows
            .filter((r) => r.value !== null)
            .map((r) => ({
              // World Bank annual observations are keyed by calendar year.
              date: `${r.date}-12-31`,
              value: r.value! * (spec.scale ?? 1),
            })),
        );

        if (points.length === 0) {
          warnings.push(`${code}: World Bank returned no observations`);
          continue;
        }
        series.push({ indicatorCode: code, points, resolvedVia: 'world-bank' });
      } catch (err) {
        warnings.push(`${code}: ${(err as Error).message}`);
        ctx.logger.warn({ code, err: (err as Error).message }, 'world bank series failed');
      }
    }

    return { series, warnings };
  },
};
