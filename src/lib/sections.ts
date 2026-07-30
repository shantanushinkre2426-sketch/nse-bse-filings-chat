import type { Category } from '@prisma/client';

/**
 * Section registry.
 *
 * Drives navigation, routing, the command palette and the section API. Kept
 * free of server imports so the client bundle can use it directly.
 *
 * `groups` control the layout inside a section: each group becomes a panel of
 * related series, in the order an analyst would read them.
 */

export interface SectionGroup {
  name: string;
  /** Indicator codes, rendered in this order. */
  codes: string[];
  /** Render the group as a chart panel rather than a card grid. */
  layout?: 'cards' | 'chart' | 'table';
}

export interface SectionDef {
  key: string;
  /** URL segment under `/terminal`. */
  slug: string;
  title: string;
  /** One line describing what question the section answers. */
  subtitle: string;
  category: Category | null;
  /** lucide-react icon name, resolved in the nav component. */
  icon: string;
  /** Single-key shortcut when the palette is closed. */
  shortcut?: string;
  groups: SectionGroup[];
}

export const SECTIONS: SectionDef[] = [
  {
    key: 'executive',
    slug: '',
    title: 'Executive Summary',
    subtitle: 'The state of the Indian economy in one screen',
    category: 'EXECUTIVE',
    icon: 'LayoutDashboard',
    shortcut: '1',
    groups: [],
  },
  {
    key: 'growth',
    slug: 'growth',
    title: 'Growth',
    subtitle: 'National accounts, sectoral value added and the expenditure split',
    category: 'GROWTH',
    icon: 'TrendingUp',
    shortcut: '2',
    groups: [
      { name: 'Headline', codes: ['IN.GDP.REAL.GROWTH', 'IN.GVA.GROWTH', 'IN.GDP.NOMINAL.GROWTH', 'IN.GDP.DEFLATOR'] },
      { name: 'Sectoral GVA', codes: ['IN.GVA.AGRICULTURE', 'IN.GVA.MANUFACTURING', 'IN.GVA.CONSTRUCTION', 'IN.GVA.SERVICES', 'IN.GVA.MINING'] },
      { name: 'Expenditure Side', codes: ['IN.PFCE.GROWTH', 'IN.GFCF.GROWTH', 'IN.GFCE.GROWTH'] },
      { name: 'Levels & Ratios', codes: ['IN.GDP.NOMINAL.USD', 'IN.GDP.NOMINAL.INR', 'IN.GDP.PERCAPITA.USD', 'IN.GFCF.PCT.GDP', 'IN.GROSS.SAVINGS.PCT.GDP'] },
    ],
  },
  {
    key: 'inflation',
    slug: 'inflation',
    title: 'Inflation',
    subtitle: 'CPI, WPI, the core–headline wedge and where the pressure sits',
    category: 'INFLATION',
    icon: 'Flame',
    shortcut: '3',
    groups: [
      { name: 'Headline', codes: ['IN.CPI.HEADLINE.YOY', 'IN.CPI.CORE.YOY', 'IN.WPI.YOY', 'IN.INFLATION.EXPECTATIONS'] },
      { name: 'Components', codes: ['IN.CPI.FOOD.YOY', 'IN.CPI.FUEL.YOY', 'IN.CPI.HOUSING.YOY', 'IN.CPI.TRANSPORT.YOY', 'IN.CPI.HEALTH.YOY', 'IN.CPI.EDUCATION.YOY'] },
      { name: 'Rural vs Urban', codes: ['IN.CPI.RURAL.YOY', 'IN.CPI.URBAN.YOY'] },
      { name: 'Wholesale', codes: ['IN.WPI.FOOD.YOY', 'IN.WPI.FUEL.YOY'] },
    ],
  },
  {
    key: 'monetary',
    slug: 'monetary',
    title: 'RBI & Monetary Policy',
    subtitle: 'The policy corridor, systemic liquidity and money aggregates',
    category: 'MONETARY',
    icon: 'Landmark',
    shortcut: '4',
    groups: [
      { name: 'Policy Corridor', codes: ['IN.REPO.RATE', 'IN.SDF.RATE', 'IN.MSF.RATE', 'IN.REVERSE.REPO', 'IN.REAL.REPO'] },
      { name: 'Reserve Requirements', codes: ['IN.CRR', 'IN.SLR'] },
      { name: 'Liquidity', codes: ['IN.LAF.NET', 'IN.CALL.RATE', 'IN.OMO.NET'] },
      { name: 'Money Aggregates', codes: ['IN.M3.GROWTH', 'IN.M0.GROWTH', 'IN.CURRENCY.CIRCULATION'] },
    ],
  },
  {
    key: 'banking',
    slug: 'banking',
    title: 'Banking',
    subtitle: 'Credit and deposit growth, asset quality and where the lending goes',
    category: 'BANKING',
    icon: 'Building2',
    shortcut: '5',
    groups: [
      { name: 'Credit & Deposits', codes: ['IN.BANK.CREDIT.GROWTH', 'IN.DEPOSIT.GROWTH', 'IN.CD.RATIO', 'IN.CASA.RATIO'] },
      { name: 'Asset Quality', codes: ['IN.GNPA.RATIO', 'IN.NNPA.RATIO', 'IN.PCR', 'IN.CRAR'] },
      { name: 'Sectoral Credit', codes: ['IN.CREDIT.RETAIL', 'IN.CREDIT.HOUSING', 'IN.CREDIT.MSME', 'IN.CREDIT.AGRICULTURE', 'IN.CREDIT.INDUSTRY', 'IN.CREDIT.SERVICES'] },
      { name: 'NBFCs', codes: ['IN.NBFC.CREDIT.GROWTH', 'IN.NBFC.GNPA'] },
    ],
  },
  {
    key: 'markets',
    slug: 'markets',
    title: 'Markets',
    subtitle: 'Benchmarks, sector rotation, flows, breadth and valuation',
    category: 'MARKETS',
    icon: 'CandlestickChart',
    shortcut: '6',
    groups: [
      { name: 'Benchmarks', codes: ['IN.NIFTY50', 'IN.SENSEX', 'IN.BANKNIFTY', 'IN.NIFTY.MIDCAP', 'IN.NIFTY.SMALLCAP', 'IN.INDIAVIX'] },
      { name: 'Sectors', codes: ['IN.NIFTY.IT', 'IN.NIFTY.AUTO', 'IN.NIFTY.PHARMA', 'IN.NIFTY.FMCG', 'IN.NIFTY.METAL', 'IN.NIFTY.REALTY', 'IN.NIFTY.ENERGY', 'IN.NIFTY.PSUBANK'] },
      { name: 'Flows & Breadth', codes: ['IN.FII.NET', 'IN.DII.NET', 'IN.MARKET.BREADTH'] },
      { name: 'Valuation', codes: ['IN.NIFTY.PE', 'IN.NIFTY.PB', 'IN.NIFTY.DIVYIELD', 'IN.MARKET.CAP', 'IN.MCAP.GDP'] },
    ],
  },
  {
    key: 'fixed-income',
    slug: 'fixed-income',
    title: 'Fixed Income',
    subtitle: 'The sovereign curve, money market, credit spreads and supply',
    category: 'FIXED_INCOME',
    icon: 'LineChart',
    shortcut: '7',
    groups: [
      { name: 'Sovereign Curve', codes: ['IN.GSEC.2Y', 'IN.GSEC.5Y', 'IN.GSEC.10Y', 'IN.GSEC.30Y', 'IN.CURVE.10Y2Y'] },
      { name: 'Money Market', codes: ['IN.TBILL.91D', 'IN.TBILL.364D', 'IN.CALL.RATE'] },
      { name: 'Credit', codes: ['IN.CORP.AAA.SPREAD', 'IN.CORP.AA.SPREAD'] },
      { name: 'Supply & Real Rates', codes: ['IN.GOVT.BORROWING.GROSS', 'IN.REAL.10Y', 'IN.US.SPREAD.10Y'] },
    ],
  },
  {
    key: 'currency',
    slug: 'currency',
    title: 'Currency',
    subtitle: 'Rupee crosses, effective exchange rates, forwards and reserve adequacy',
    category: 'CURRENCY',
    icon: 'Coins',
    shortcut: '8',
    groups: [
      { name: 'Spot', codes: ['IN.USDINR', 'IN.EURINR', 'IN.GBPINR', 'IN.JPYINR', 'GLOBAL.DXY'] },
      { name: 'Effective Rates', codes: ['IN.REER', 'IN.NEER'] },
      { name: 'Forwards & Intervention', codes: ['IN.FWD.PREMIUM.1Y', 'IN.FX.INTERVENTION.NET'] },
      { name: 'Reserve Adequacy', codes: ['IN.FOREX.RESERVES', 'IN.RESERVE.IMPORT.COVER'] },
    ],
  },
  {
    key: 'external',
    slug: 'external',
    title: 'External Sector',
    subtitle: 'Trade, the current account, capital flows and external debt',
    category: 'EXTERNAL',
    icon: 'Ship',
    shortcut: '9',
    groups: [
      { name: 'Merchandise Trade', codes: ['IN.EXPORTS.MERCH', 'IN.IMPORTS.MERCH', 'IN.TRADE.BALANCE'] },
      { name: 'Composition', codes: ['IN.OIL.IMPORTS', 'IN.GOLD.IMPORTS', 'IN.EXPORTS.SERVICES'] },
      { name: 'Balance of Payments', codes: ['IN.CAD.PCT.GDP', 'IN.REMITTANCES', 'IN.FOREX.RESERVES'] },
      { name: 'Capital Account', codes: ['IN.FDI.GROSS', 'IN.FPI.NET', 'IN.EXTDEBT.USD', 'IN.EXTDEBT.PCT.GDP'] },
    ],
  },
  {
    key: 'fiscal',
    slug: 'fiscal',
    title: 'Government Finance',
    subtitle: 'Deficits, tax buoyancy, the quality of spending and debt',
    category: 'FISCAL',
    icon: 'Scale',
    groups: [
      { name: 'Deficits', codes: ['IN.FISCAL.DEFICIT.PCT.GDP', 'IN.REVENUE.DEFICIT.PCT.GDP', 'IN.PRIMARY.DEFICIT.PCT.GDP', 'IN.FISCAL.DEFICIT.YTD.PCT'] },
      { name: 'Revenue', codes: ['IN.GST.COLLECTION', 'IN.DIRECT.TAX.YTD', 'IN.DISINVESTMENT'] },
      { name: 'Expenditure', codes: ['IN.CAPEX.YTD', 'IN.TOTAL.EXPENDITURE'] },
      { name: 'Debt & Borrowing', codes: ['IN.DEBT.GDP', 'IN.GOVT.BORROWING.GROSS'] },
    ],
  },
  {
    key: 'manufacturing',
    slug: 'manufacturing',
    title: 'Manufacturing',
    subtitle: 'Industrial production, surveys, physical output and logistics',
    category: 'MANUFACTURING',
    icon: 'Factory',
    groups: [
      { name: 'Surveys', codes: ['IN.PMI.MANUFACTURING', 'IN.PMI.SERVICES', 'IN.CAPACITY.UTILISATION'] },
      { name: 'Industrial Production', codes: ['IN.IIP.YOY', 'IN.IIP.MANUFACTURING', 'IN.IIP.MINING', 'IN.IIP.ELECTRICITY', 'IN.CORE.INDUSTRIES'] },
      { name: 'Use-based', codes: ['IN.IIP.CAPITAL.GOODS', 'IN.IIP.CONSUMER.DURABLES', 'IN.IIP.CONSUMER.NONDURABLES'] },
      { name: 'Physical Output & Logistics', codes: ['IN.STEEL.PRODUCTION', 'IN.CEMENT.PRODUCTION', 'IN.RAIL.FREIGHT', 'IN.PORT.TRAFFIC'] },
    ],
  },
  {
    key: 'consumption',
    slug: 'consumption',
    title: 'Consumption',
    subtitle: 'High-frequency demand: payments, mobility, autos and sentiment',
    category: 'CONSUMPTION',
    icon: 'ShoppingCart',
    groups: [
      { name: 'Digital Payments', codes: ['IN.UPI.VALUE', 'IN.UPI.VOLUME', 'IN.CREDIT.CARD.SPEND'] },
      { name: 'Autos', codes: ['IN.AUTO.SALES.PV', 'IN.AUTO.SALES.2W', 'IN.AUTO.SALES.CV'] },
      { name: 'Mobility & Goods Movement', codes: ['IN.FASTAG.VALUE', 'IN.AIR.PASSENGERS', 'IN.GST.EWAY.BILLS'] },
      { name: 'Sentiment', codes: ['IN.CONSUMER.CONFIDENCE'] },
    ],
  },
  {
    key: 'labour',
    slug: 'labour',
    title: 'Labour',
    subtitle: 'Employment, participation, formalisation and rural distress',
    category: 'LABOUR',
    icon: 'Users',
    groups: [
      { name: 'Employment', codes: ['IN.UNEMPLOYMENT.PLFS', 'IN.LFPR.PLFS', 'IN.WPR.PLFS'] },
      { name: 'Formal Job Creation', codes: ['IN.EPFO.ADDITIONS'] },
      { name: 'Wages & Rural Stress', codes: ['IN.RURAL.WAGE.GROWTH', 'IN.MGNREGA.DEMAND'] },
    ],
  },
  {
    key: 'housing',
    slug: 'housing',
    title: 'Housing',
    subtitle: 'Prices, volumes, inventory overhang and the cost of a mortgage',
    category: 'HOUSING',
    icon: 'Home',
    groups: [
      { name: 'Prices', codes: ['IN.HOUSING.PRICE.INDEX', 'IN.NHB.RESIDEX'] },
      { name: 'Volumes', codes: ['IN.HOME.SALES', 'IN.HOME.LAUNCHES', 'IN.HOME.INVENTORY.MONTHS'] },
      { name: 'Financing', codes: ['IN.MORTGAGE.RATE', 'IN.CREDIT.HOUSING'] },
    ],
  },
  {
    key: 'agriculture',
    slug: 'agriculture',
    title: 'Agriculture',
    subtitle: 'Monsoon, reservoirs, sowing and the rural demand impulse',
    category: 'AGRICULTURE',
    icon: 'Sprout',
    groups: [
      { name: 'Weather', codes: ['IN.MONSOON.RAINFALL.DEV', 'IN.RESERVOIR.LEVEL'] },
      { name: 'Sowing & Output', codes: ['IN.KHARIF.SOWING', 'IN.RABI.SOWING', 'IN.FOODGRAIN.PRODUCTION'] },
      { name: 'Policy & Inputs', codes: ['IN.MSP.WHEAT', 'IN.MSP.RICE', 'IN.FERTILISER.SALES'] },
      { name: 'Rural Demand', codes: ['IN.TRACTOR.SALES', 'IN.AUTO.SALES.2W', 'IN.RURAL.WAGE.GROWTH'] },
    ],
  },
  {
    key: 'energy',
    slug: 'energy',
    title: 'Energy',
    subtitle: 'Power, fuels, the crude import bill and the renewable build-out',
    category: 'ENERGY',
    icon: 'Zap',
    groups: [
      { name: 'Electricity', codes: ['IN.POWER.GENERATION', 'IN.POWER.PEAK.DEMAND', 'IN.RENEWABLE.CAPACITY'] },
      { name: 'Fuels', codes: ['IN.COAL.PRODUCTION', 'IN.PETROL.CONSUMPTION', 'IN.DIESEL.CONSUMPTION'] },
      { name: 'Crude', codes: ['IN.CRUDE.BASKET', 'IN.CRUDE.IMPORT.VOLUME', 'IN.OIL.IMPORTS', 'GLOBAL.OIL.BRENT'] },
    ],
  },
  {
    key: 'global',
    slug: 'global',
    title: 'Global Monitor',
    subtitle: 'The external backdrop and how it transmits to India',
    category: 'GLOBAL',
    icon: 'Globe',
    groups: [
      { name: 'Policy Rates', codes: ['US.FEDFUNDS', 'EU.ECB.DEPO', 'UK.BOE.RATE', 'CN.PBOC.LPR'] },
      { name: 'United States', codes: ['US.CPI.YOY', 'US.NFP.CHANGE', 'US.UNEMPLOYMENT', 'US.10Y', 'US.SP500'] },
      { name: 'Commodities & Dollar', codes: ['GLOBAL.OIL.BRENT', 'GLOBAL.GOLD.USD', 'GLOBAL.COPPER', 'GLOBAL.DXY'] },
      { name: 'Trade & Activity', codes: ['GLOBAL.BALTIC.DRY', 'GLOBAL.PMI.MANUFACTURING', 'CN.GDP.GROWTH', 'IN.US.SPREAD.10Y'] },
    ],
  },
];

export const SECTION_BY_SLUG = new Map(SECTIONS.map((s) => [s.slug, s]));
export const SECTION_BY_KEY = new Map(SECTIONS.map((s) => [s.key, s]));

/** Navigation entries that are not data sections. */
export const UTILITY_ROUTES = [
  { slug: 'calendar', title: 'Calendar', icon: 'CalendarDays', subtitle: 'Upcoming releases and what the market expects' },
  { slug: 'news', title: 'News', icon: 'Newspaper', subtitle: 'Macro headlines, categorised and summarised' },
  { slug: 'alerts', title: 'Alerts', icon: 'BellRing', subtitle: 'Threshold monitoring across every series' },
  { slug: 'analytics', title: 'Analytics', icon: 'Sigma', subtitle: 'Compare, correlate, regress and forecast' },
  { slug: 'system', title: 'System', icon: 'Activity', subtitle: 'Pipeline health, source coverage and freshness' },
] as const;

/** Every indicator code referenced by a section, de-duplicated. */
export function codesForSection(section: SectionDef): string[] {
  return Array.from(new Set(section.groups.flatMap((g) => g.codes)));
}
