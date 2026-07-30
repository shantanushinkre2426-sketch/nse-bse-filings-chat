import { alphaVantageConnector, stooqConnector, yahooConnector } from './connectors/market-data';
import { baselineConnector } from './connectors/baseline';
import { dataGovInConnector, rbiConnector } from './connectors/india-official';
import { derivedConnector } from './connectors/derived';
import { fredConnector } from './connectors/fred';
import { nseConnector } from './connectors/nse';
import { pythonConnector } from './connectors/python-bridge';
import { worldBankConnector } from './connectors/world-bank';
import type { Connector } from './types';

/**
 * Connector registry.
 *
 * Order matters: the scheduler runs connectors in this sequence within a cycle
 * so that `derived` sees fresh inputs and `baseline` only backfills the gaps
 * left by upstreams that did answer.
 */
export const CONNECTORS: Connector[] = [
  baselineConnector,
  worldBankConnector,
  fredConnector,
  yahooConnector,
  stooqConnector,
  alphaVantageConnector,
  nseConnector,
  rbiConnector,
  dataGovInConnector,
  pythonConnector,
  derivedConnector,
];

const BY_CODE = new Map(CONNECTORS.map((c) => [c.code, c]));

export function getConnector(code: string): Connector | undefined {
  return BY_CODE.get(code);
}

/** Connectors whose credentials are present (or which need none). */
export function enabledConnectors(): Connector[] {
  return CONNECTORS.filter((c) => c.isEnabled());
}
