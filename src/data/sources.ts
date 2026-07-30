import type { SourceTier } from '@prisma/client';

/**
 * Provenance registry.
 *
 * Every indicator resolves to exactly one entry here, and the UI shows it on
 * the card, the chart footer and the CSV export. Priority ordering follows the
 * classic macro-desk convention: the statistical agency beats the multilateral
 * estimate, which beats the market data vendor.
 */

export interface SourceSeed {
  code: string;
  name: string;
  shortName: string;
  tier: SourceTier;
  homepage: string;
  datasetUrl?: string;
  licence?: string;
  typicalLagDays?: number;
}

export const SOURCES: SourceSeed[] = [
  {
    code: 'RBI_DBIE',
    name: 'Reserve Bank of India — Database on Indian Economy',
    shortName: 'RBI',
    tier: 'OFFICIAL',
    homepage: 'https://www.rbi.org.in',
    datasetUrl: 'https://dbie.rbi.org.in',
    licence: 'Government Open Data License — India',
    typicalLagDays: 7,
  },
  {
    code: 'MOSPI',
    name: 'Ministry of Statistics and Programme Implementation / NSO',
    shortName: 'MoSPI',
    tier: 'OFFICIAL',
    homepage: 'https://www.mospi.gov.in',
    datasetUrl: 'https://api.data.gov.in',
    licence: 'Government Open Data License — India',
    typicalLagDays: 12,
  },
  {
    code: 'MOF',
    name: 'Ministry of Finance — Budget and Controller General of Accounts',
    shortName: 'MoF',
    tier: 'OFFICIAL',
    homepage: 'https://finmin.nic.in',
    datasetUrl: 'https://cga.nic.in/MonthlyReport.aspx',
    typicalLagDays: 30,
  },
  {
    code: 'GSTN',
    name: 'Goods and Services Tax Network',
    shortName: 'GSTN',
    tier: 'OFFICIAL',
    homepage: 'https://www.gst.gov.in',
    typicalLagDays: 1,
  },
  {
    code: 'DGCIS',
    name: 'Directorate General of Commercial Intelligence and Statistics',
    shortName: 'DGCI&S',
    tier: 'OFFICIAL',
    homepage: 'https://www.dgciskol.gov.in',
    typicalLagDays: 15,
  },
  {
    code: 'DPIIT',
    name: 'Department for Promotion of Industry and Internal Trade',
    shortName: 'DPIIT',
    tier: 'OFFICIAL',
    homepage: 'https://dpiit.gov.in',
    typicalLagDays: 14,
  },
  {
    code: 'SEBI',
    name: 'Securities and Exchange Board of India',
    shortName: 'SEBI',
    tier: 'OFFICIAL',
    homepage: 'https://www.sebi.gov.in',
    typicalLagDays: 3,
  },
  {
    code: 'IMD',
    name: 'India Meteorological Department',
    shortName: 'IMD',
    tier: 'OFFICIAL',
    homepage: 'https://mausam.imd.gov.in',
    typicalLagDays: 1,
  },
  {
    code: 'CWC',
    name: 'Central Water Commission — Reservoir Storage Bulletin',
    shortName: 'CWC',
    tier: 'OFFICIAL',
    homepage: 'https://cwc.gov.in',
    typicalLagDays: 3,
  },
  {
    code: 'CEA',
    name: 'Central Electricity Authority',
    shortName: 'CEA',
    tier: 'OFFICIAL',
    homepage: 'https://cea.nic.in',
    typicalLagDays: 10,
  },
  {
    code: 'PPAC',
    name: 'Petroleum Planning and Analysis Cell',
    shortName: 'PPAC',
    tier: 'OFFICIAL',
    homepage: 'https://ppac.gov.in',
    typicalLagDays: 20,
  },
  {
    code: 'EPFO',
    name: 'Employees Provident Fund Organisation — Payroll Statistics',
    shortName: 'EPFO',
    tier: 'OFFICIAL',
    homepage: 'https://www.epfindia.gov.in',
    typicalLagDays: 45,
  },
  {
    code: 'NPCI',
    name: 'National Payments Corporation of India',
    shortName: 'NPCI',
    tier: 'OFFICIAL',
    homepage: 'https://www.npci.org.in',
    typicalLagDays: 1,
  },
  {
    code: 'NHB',
    name: 'National Housing Bank — RESIDEX',
    shortName: 'NHB',
    tier: 'OFFICIAL',
    homepage: 'https://nhb.org.in',
    typicalLagDays: 60,
  },
  {
    code: 'NSE',
    name: 'National Stock Exchange of India',
    shortName: 'NSE',
    tier: 'EXCHANGE',
    homepage: 'https://www.nseindia.com',
    typicalLagDays: 0,
  },
  {
    code: 'BSE',
    name: 'BSE Limited',
    shortName: 'BSE',
    tier: 'EXCHANGE',
    homepage: 'https://www.bseindia.com',
    typicalLagDays: 0,
  },
  {
    code: 'CCIL',
    name: 'Clearing Corporation of India — NDS-OM',
    shortName: 'CCIL',
    tier: 'EXCHANGE',
    homepage: 'https://www.ccilindia.com',
    typicalLagDays: 0,
  },
  {
    code: 'WORLD_BANK',
    name: 'World Bank Open Data',
    shortName: 'World Bank',
    tier: 'MULTILATERAL',
    homepage: 'https://data.worldbank.org',
    datasetUrl: 'https://api.worldbank.org/v2',
    licence: 'CC BY 4.0',
    typicalLagDays: 240,
  },
  {
    code: 'IMF',
    name: 'International Monetary Fund — IFS / WEO',
    shortName: 'IMF',
    tier: 'MULTILATERAL',
    homepage: 'https://data.imf.org',
    typicalLagDays: 90,
  },
  {
    code: 'OECD',
    name: 'OECD Statistics',
    shortName: 'OECD',
    tier: 'MULTILATERAL',
    homepage: 'https://data.oecd.org',
    typicalLagDays: 60,
  },
  {
    code: 'FRED',
    name: 'Federal Reserve Economic Data — St. Louis Fed',
    shortName: 'FRED',
    tier: 'MARKET',
    homepage: 'https://fred.stlouisfed.org',
    typicalLagDays: 1,
  },
  {
    code: 'YAHOO',
    name: 'Yahoo Finance',
    shortName: 'Yahoo',
    tier: 'MARKET',
    homepage: 'https://finance.yahoo.com',
    typicalLagDays: 0,
  },
  {
    code: 'STOOQ',
    name: 'Stooq end-of-day market data',
    shortName: 'Stooq',
    tier: 'MARKET',
    homepage: 'https://stooq.com',
    typicalLagDays: 1,
  },
  {
    code: 'ALPHA_VANTAGE',
    name: 'Alpha Vantage',
    shortName: 'Alpha Vantage',
    tier: 'MARKET',
    homepage: 'https://www.alphavantage.co',
    typicalLagDays: 0,
  },
  {
    code: 'TRADING_ECONOMICS',
    name: 'Trading Economics',
    shortName: 'TradingEconomics',
    tier: 'MARKET',
    homepage: 'https://tradingeconomics.com',
    typicalLagDays: 0,
  },
  {
    code: 'SP_GLOBAL',
    name: 'S&P Global / HSBC India PMI',
    shortName: 'S&P Global',
    tier: 'MARKET',
    homepage: 'https://www.pmi.spglobal.com',
    typicalLagDays: 1,
  },
  {
    code: 'WGC',
    name: 'World Gold Council',
    shortName: 'WGC',
    tier: 'MARKET',
    homepage: 'https://www.gold.org',
    typicalLagDays: 30,
  },
  {
    code: 'DERIVED',
    name: 'Computed inside India Macro Terminal',
    shortName: 'Terminal',
    tier: 'DERIVED',
    homepage: '/',
    typicalLagDays: 0,
  },
];

export const SOURCE_BY_CODE = new Map(SOURCES.map((s) => [s.code, s]));
