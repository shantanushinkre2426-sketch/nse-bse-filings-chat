import type { Category, Frequency, Polarity, Unit } from '@prisma/client';

/**
 * The indicator catalogue.
 *
 * This file is the single definition of what the terminal tracks. Sections in
 * the UI are projections of `category`, the executive board is the
 * `isKeyIndicator` subset ordered by `displayOrder`, and the ETL scheduler
 * derives its work list from `connector`.
 *
 * Thresholds encode the desk convention for "comfortable / watch / stressed"
 * given each series' `polarity`; see `evaluateStatus` in
 * `src/server/services/indicator-status.ts`.
 */

export interface IndicatorSeed {
  code: string;
  name: string;
  shortName: string;
  category: Category;
  subCategory?: string;
  unit: Unit;
  frequency: Frequency;
  polarity?: Polarity;
  decimals?: number;
  isKeyIndicator?: boolean;
  displayOrder?: number;
  thresholdGreen?: number;
  thresholdAmber?: number;
  sourceCode: string;
  connector?: string;
  providerRef?: string;
  fallbackRefs?: string[];
  description?: string;
  methodology?: string;
  seasonallyAdjusted?: boolean;
}

/** Terse builder so the catalogue stays readable at ~150 entries. */
function ind(seed: IndicatorSeed): IndicatorSeed {
  return { decimals: 2, polarity: 'NEUTRAL', displayOrder: 1000, ...seed };
}

export const INDICATORS: IndicatorSeed[] = [
  // =========================================================================
  // EXECUTIVE SUMMARY — the seventeen numbers that open the morning
  // =========================================================================
  ind({
    code: 'IN.GDP.REAL.GROWTH', name: 'Real GDP Growth (YoY)', shortName: 'GDP Growth',
    category: 'GROWTH', subCategory: 'Headline', unit: 'PERCENT_YOY', frequency: 'QUARTERLY',
    polarity: 'HIGHER_IS_BETTER', decimals: 1, isKeyIndicator: true, displayOrder: 10,
    thresholdGreen: 6.5, thresholdAmber: 5.0, sourceCode: 'MOSPI', connector: 'baseline',
    fallbackRefs: ['world-bank'],
    description:
      'Year-on-year growth in real gross domestic product at constant 2011-12 prices, published by the National Statistical Office.',
    methodology:
      'NSO releases provisional quarterly estimates roughly two months after quarter end, revised in subsequent rounds and again in the annual Provisional Estimates.',
  }),
  ind({
    code: 'IN.CPI.HEADLINE.YOY', name: 'CPI Inflation (Combined, YoY)', shortName: 'CPI Inflation',
    category: 'INFLATION', subCategory: 'Headline', unit: 'PERCENT_YOY', frequency: 'MONTHLY',
    polarity: 'LOWER_IS_BETTER', decimals: 2, isKeyIndicator: true, displayOrder: 20,
    thresholdGreen: 4.0, thresholdAmber: 6.0, sourceCode: 'MOSPI', connector: 'data-gov-in',
    fallbackRefs: ['baseline'],
    description:
      'All-India combined (rural + urban) Consumer Price Index inflation. The RBI’s flexible inflation-targeting mandate is 4% with a ±2% tolerance band.',
    methodology: 'Base 2012=100. Released on the 12th of the following month by MoSPI.',
  }),
  ind({
    code: 'IN.REPO.RATE', name: 'RBI Policy Repo Rate', shortName: 'Repo Rate',
    category: 'MONETARY', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR',
    decimals: 2, isKeyIndicator: true, displayOrder: 30, sourceCode: 'RBI_DBIE',
    connector: 'rbi-dbie', fallbackRefs: ['baseline'],
    description: 'The rate at which the RBI lends overnight to banks against government securities; the operative anchor of the corridor.',
  }),
  ind({
    code: 'IN.GSEC.10Y', name: '10-Year G-Sec Yield', shortName: '10Y Yield',
    category: 'FIXED_INCOME', subCategory: 'Sovereign Curve', unit: 'PERCENT', frequency: 'DAILY',
    decimals: 3, isKeyIndicator: true, displayOrder: 40, sourceCode: 'CCIL',
    connector: 'baseline', fallbackRefs: ['stooq'],
    description: 'Benchmark 10-year Government of India security yield from NDS-OM secondary market trades.',
  }),
  ind({
    code: 'IN.USDINR', name: 'USD/INR Spot', shortName: 'USDINR',
    category: 'CURRENCY', subCategory: 'Spot', unit: 'INR', frequency: 'DAILY',
    polarity: 'LOWER_IS_BETTER', decimals: 3, isKeyIndicator: true, displayOrder: 50,
    sourceCode: 'RBI_DBIE', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'alpha-vantage', 'baseline'],
    description: 'Indian rupees per US dollar, RBI reference rate convention.',
  }),
  ind({
    code: 'IN.SENSEX', name: 'BSE Sensex', shortName: 'Sensex',
    category: 'MARKETS', subCategory: 'Benchmarks', unit: 'POINTS', frequency: 'DAILY',
    polarity: 'HIGHER_IS_BETTER', decimals: 2, isKeyIndicator: true, displayOrder: 60,
    sourceCode: 'BSE', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'],
    description: 'Free-float market-capitalisation weighted index of 30 large BSE-listed companies.',
  }),
  ind({
    code: 'IN.NIFTY50', name: 'NSE Nifty 50', shortName: 'Nifty 50',
    category: 'MARKETS', subCategory: 'Benchmarks', unit: 'POINTS', frequency: 'DAILY',
    polarity: 'HIGHER_IS_BETTER', decimals: 2, isKeyIndicator: true, displayOrder: 70,
    sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'],
    description: 'Free-float market-capitalisation weighted index of 50 large NSE-listed companies.',
  }),
  ind({
    code: 'IN.INDIAVIX', name: 'India VIX', shortName: 'India VIX',
    category: 'MARKETS', subCategory: 'Volatility', unit: 'POINTS', frequency: 'DAILY',
    polarity: 'LOWER_IS_BETTER', decimals: 2, isKeyIndicator: true, displayOrder: 80,
    thresholdGreen: 14, thresholdAmber: 20, sourceCode: 'NSE', connector: 'yahoo-finance',
    fallbackRefs: ['baseline'],
    description: 'Thirty-day implied volatility of Nifty options, computed on the CBOE methodology.',
  }),
  ind({
    code: 'IN.FOREX.RESERVES', name: 'Foreign Exchange Reserves', shortName: 'FX Reserves',
    category: 'EXTERNAL', subCategory: 'Reserves', unit: 'USD_BILLION', frequency: 'WEEKLY',
    polarity: 'HIGHER_IS_BETTER', decimals: 1, isKeyIndicator: true, displayOrder: 90,
    sourceCode: 'RBI_DBIE', connector: 'rbi-dbie', fallbackRefs: ['baseline'],
    description: 'Total reserves including foreign currency assets, gold, SDRs and the IMF reserve tranche position, from the Weekly Statistical Supplement.',
  }),
  ind({
    code: 'IN.CAD.PCT.GDP', name: 'Current Account Balance', shortName: 'Current Account',
    category: 'EXTERNAL', subCategory: 'Balance of Payments', unit: 'PERCENT_OF_GDP',
    frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, isKeyIndicator: true,
    displayOrder: 100, thresholdGreen: -1.0, thresholdAmber: -2.5, sourceCode: 'RBI_DBIE',
    connector: 'baseline', fallbackRefs: ['world-bank'],
    description: 'Current account balance as a share of GDP. A deficit wider than roughly 2.5% of GDP has historically pressured the rupee.',
  }),
  ind({
    code: 'IN.FISCAL.DEFICIT.PCT.GDP', name: 'Central Fiscal Deficit', shortName: 'Fiscal Deficit',
    category: 'FISCAL', subCategory: 'Deficit', unit: 'PERCENT_OF_GDP', frequency: 'ANNUAL',
    polarity: 'LOWER_IS_BETTER', decimals: 2, isKeyIndicator: true, displayOrder: 110,
    thresholdGreen: 4.5, thresholdAmber: 6.0, sourceCode: 'MOF', connector: 'baseline',
    description: 'Union government fiscal deficit as a share of GDP, budget estimates revised through the year by the Controller General of Accounts.',
  }),
  ind({
    code: 'IN.IIP.YOY', name: 'Index of Industrial Production (YoY)', shortName: 'IIP Growth',
    category: 'MANUFACTURING', subCategory: 'Output', unit: 'PERCENT_YOY', frequency: 'MONTHLY',
    polarity: 'HIGHER_IS_BETTER', decimals: 1, isKeyIndicator: true, displayOrder: 120,
    thresholdGreen: 5.0, thresholdAmber: 2.0, sourceCode: 'MOSPI', connector: 'data-gov-in',
    fallbackRefs: ['baseline'],
    description: 'Year-on-year growth in the Index of Industrial Production, base 2011-12=100.',
  }),
  ind({
    code: 'IN.PMI.MANUFACTURING', name: 'Manufacturing PMI', shortName: 'PMI Mfg',
    category: 'MANUFACTURING', subCategory: 'Surveys', unit: 'INDEX', frequency: 'MONTHLY',
    polarity: 'HIGHER_IS_BETTER', decimals: 1, isKeyIndicator: true, displayOrder: 130,
    thresholdGreen: 53, thresholdAmber: 50, sourceCode: 'SP_GLOBAL', connector: 'baseline',
    description: 'HSBC India Manufacturing Purchasing Managers’ Index compiled by S&P Global. Above 50 signals expansion.',
  }),
  ind({
    code: 'IN.PMI.SERVICES', name: 'Services PMI', shortName: 'PMI Services',
    category: 'MANUFACTURING', subCategory: 'Surveys', unit: 'INDEX', frequency: 'MONTHLY',
    polarity: 'HIGHER_IS_BETTER', decimals: 1, isKeyIndicator: true, displayOrder: 140,
    thresholdGreen: 55, thresholdAmber: 50, sourceCode: 'SP_GLOBAL', connector: 'baseline',
    description: 'HSBC India Services PMI. Services are roughly 55% of gross value added, so this is the single best monthly read on activity.',
  }),
  ind({
    code: 'IN.BANK.CREDIT.GROWTH', name: 'Non-food Bank Credit Growth (YoY)', shortName: 'Credit Growth',
    category: 'BANKING', subCategory: 'Credit', unit: 'PERCENT_YOY', frequency: 'FORTNIGHTLY',
    polarity: 'HIGHER_IS_BETTER', decimals: 1, isKeyIndicator: true, displayOrder: 150,
    thresholdGreen: 12, thresholdAmber: 8, sourceCode: 'RBI_DBIE', connector: 'rbi-dbie',
    fallbackRefs: ['baseline'],
    description: 'Year-on-year growth in scheduled commercial bank non-food credit, from the RBI Weekly Statistical Supplement.',
  }),
  ind({
    code: 'IN.M3.GROWTH', name: 'Broad Money (M3) Growth', shortName: 'M3 Growth',
    category: 'MONETARY', subCategory: 'Aggregates', unit: 'PERCENT_YOY', frequency: 'FORTNIGHTLY',
    decimals: 1, isKeyIndicator: true, displayOrder: 160, sourceCode: 'RBI_DBIE',
    connector: 'rbi-dbie', fallbackRefs: ['baseline'],
    description: 'Year-on-year growth in broad money: currency with the public, demand and time deposits, and other deposits with the RBI.',
  }),
  ind({
    code: 'IN.CPI.CORE.YOY', name: 'Core CPI Inflation (ex food & fuel)', shortName: 'Core CPI',
    category: 'INFLATION', subCategory: 'Core', unit: 'PERCENT_YOY', frequency: 'MONTHLY',
    polarity: 'LOWER_IS_BETTER', decimals: 2, isKeyIndicator: true, displayOrder: 170,
    thresholdGreen: 4.5, thresholdAmber: 5.5, sourceCode: 'MOSPI', connector: 'baseline',
    description: 'CPI excluding food and beverages and fuel and light — the RBI’s preferred gauge of underlying price pressure.',
  }),

  // =========================================================================
  // GROWTH
  // =========================================================================
  ind({ code: 'IN.GDP.NOMINAL.USD', name: 'Nominal GDP', shortName: 'Nominal GDP', category: 'GROWTH', subCategory: 'Headline', unit: 'USD_BILLION', frequency: 'ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 200, sourceCode: 'WORLD_BANK', connector: 'world-bank', fallbackRefs: ['baseline'], description: 'Gross domestic product at current market prices in US dollars.' }),
  ind({ code: 'IN.GDP.NOMINAL.INR', name: 'Nominal GDP (₹ lakh crore)', shortName: 'Nominal GDP ₹', category: 'GROWTH', subCategory: 'Headline', unit: 'INR_LAKH_CRORE', frequency: 'ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 205, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GDP.NOMINAL.GROWTH', name: 'Nominal GDP Growth', shortName: 'Nominal Growth', category: 'GROWTH', subCategory: 'Headline', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 210, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GVA.GROWTH', name: 'Gross Value Added Growth', shortName: 'GVA Growth', category: 'GROWTH', subCategory: 'Headline', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 215, sourceCode: 'MOSPI', connector: 'baseline', description: 'GVA at basic prices strips out net indirect taxes and is the cleaner read on production-side activity.' }),
  ind({ code: 'IN.GVA.AGRICULTURE', name: 'GVA — Agriculture & Allied', shortName: 'GVA Agri', category: 'GROWTH', subCategory: 'Sectoral GVA', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 220, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GVA.MANUFACTURING', name: 'GVA — Manufacturing', shortName: 'GVA Mfg', category: 'GROWTH', subCategory: 'Sectoral GVA', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 225, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GVA.CONSTRUCTION', name: 'GVA — Construction', shortName: 'GVA Construction', category: 'GROWTH', subCategory: 'Sectoral GVA', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 230, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GVA.SERVICES', name: 'GVA — Services', shortName: 'GVA Services', category: 'GROWTH', subCategory: 'Sectoral GVA', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 235, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GVA.MINING', name: 'GVA — Mining & Quarrying', shortName: 'GVA Mining', category: 'GROWTH', subCategory: 'Sectoral GVA', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', decimals: 1, displayOrder: 240, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.PFCE.GROWTH', name: 'Private Final Consumption Growth', shortName: 'PFCE', category: 'GROWTH', subCategory: 'Expenditure', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 245, sourceCode: 'MOSPI', connector: 'baseline', description: 'Household consumption is roughly 60% of GDP; its momentum drives the demand cycle.' }),
  ind({ code: 'IN.GFCE.GROWTH', name: 'Government Consumption Growth', shortName: 'GFCE', category: 'GROWTH', subCategory: 'Expenditure', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', decimals: 1, displayOrder: 250, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.GFCF.GROWTH', name: 'Gross Fixed Capital Formation Growth', shortName: 'GFCF', category: 'GROWTH', subCategory: 'Expenditure', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 255, sourceCode: 'MOSPI', connector: 'baseline', description: 'The investment cycle. Sustained GFCF growth above nominal GDP growth is the signature of a capex upturn.' }),
  ind({ code: 'IN.GFCF.PCT.GDP', name: 'Investment Rate (GFCF / GDP)', shortName: 'Investment Rate', category: 'GROWTH', subCategory: 'Expenditure', unit: 'PERCENT_OF_GDP', frequency: 'ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 260, sourceCode: 'WORLD_BANK', connector: 'world-bank', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.GDP.PERCAPITA.USD', name: 'GDP per Capita', shortName: 'GDP/Capita', category: 'GROWTH', subCategory: 'Headline', unit: 'USD', frequency: 'ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 265, sourceCode: 'WORLD_BANK', connector: 'world-bank', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.GDP.DEFLATOR', name: 'GDP Deflator (YoY)', shortName: 'GDP Deflator', category: 'GROWTH', subCategory: 'Prices', unit: 'PERCENT_YOY', frequency: 'ANNUAL', decimals: 1, displayOrder: 270, sourceCode: 'WORLD_BANK', connector: 'world-bank', fallbackRefs: ['baseline'], description: 'The broadest measure of economy-wide price change; the wedge between nominal and real GDP growth.' }),
  ind({ code: 'IN.GROSS.SAVINGS.PCT.GDP', name: 'Gross Savings Rate', shortName: 'Savings Rate', category: 'GROWTH', subCategory: 'Expenditure', unit: 'PERCENT_OF_GDP', frequency: 'ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 275, sourceCode: 'WORLD_BANK', connector: 'world-bank', fallbackRefs: ['baseline'] }),

  // =========================================================================
  // INFLATION
  // =========================================================================
  ind({ code: 'IN.CPI.HEADLINE.INDEX', name: 'CPI Index Level (Combined)', shortName: 'CPI Index', category: 'INFLATION', subCategory: 'Headline', unit: 'INDEX', frequency: 'MONTHLY', decimals: 1, displayOrder: 300, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CPI.FOOD.YOY', name: 'Food & Beverages Inflation', shortName: 'Food Inflation', category: 'INFLATION', subCategory: 'Components', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 305, thresholdGreen: 4, thresholdAmber: 7, sourceCode: 'MOSPI', connector: 'baseline', description: 'Food carries a 45.9% weight in the combined CPI basket — the dominant swing factor in Indian headline inflation.' }),
  ind({ code: 'IN.CPI.FUEL.YOY', name: 'Fuel & Light Inflation', shortName: 'Fuel Inflation', category: 'INFLATION', subCategory: 'Components', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 310, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CPI.RURAL.YOY', name: 'Rural CPI Inflation', shortName: 'Rural CPI', category: 'INFLATION', subCategory: 'Geography', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 315, sourceCode: 'MOSPI', connector: 'data-gov-in', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.CPI.URBAN.YOY', name: 'Urban CPI Inflation', shortName: 'Urban CPI', category: 'INFLATION', subCategory: 'Geography', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 320, sourceCode: 'MOSPI', connector: 'data-gov-in', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.CPI.HOUSING.YOY', name: 'Housing Inflation', shortName: 'Housing CPI', category: 'INFLATION', subCategory: 'Components', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 325, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CPI.HEALTH.YOY', name: 'Health Inflation', shortName: 'Health CPI', category: 'INFLATION', subCategory: 'Components', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 330, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CPI.EDUCATION.YOY', name: 'Education Inflation', shortName: 'Education CPI', category: 'INFLATION', subCategory: 'Components', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 335, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CPI.TRANSPORT.YOY', name: 'Transport & Communication Inflation', shortName: 'Transport CPI', category: 'INFLATION', subCategory: 'Components', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 340, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.WPI.YOY', name: 'Wholesale Price Index Inflation', shortName: 'WPI', category: 'INFLATION', subCategory: 'Wholesale', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 345, thresholdGreen: 3, thresholdAmber: 6, sourceCode: 'MOSPI', connector: 'baseline', description: 'WPI leads CPI at the margin because it is dominated by manufactured and primary goods rather than services.' }),
  ind({ code: 'IN.WPI.FOOD.YOY', name: 'WPI Food Articles', shortName: 'WPI Food', category: 'INFLATION', subCategory: 'Wholesale', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 350, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.WPI.FUEL.YOY', name: 'WPI Fuel & Power', shortName: 'WPI Fuel', category: 'INFLATION', subCategory: 'Wholesale', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 355, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.INFLATION.EXPECTATIONS', name: 'Household Inflation Expectations (1Y ahead)', shortName: 'Inflation Expectations', category: 'INFLATION', subCategory: 'Expectations', unit: 'PERCENT', frequency: 'QUARTERLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 360, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Median one-year-ahead expectation from the RBI Inflation Expectations Survey of Households.' }),

  // =========================================================================
  // MONETARY POLICY
  // =========================================================================
  ind({ code: 'IN.REVERSE.REPO', name: 'Reverse Repo Rate', shortName: 'Reverse Repo', category: 'MONETARY', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 400, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.SDF.RATE', name: 'Standing Deposit Facility Rate', shortName: 'SDF', category: 'MONETARY', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 405, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Floor of the liquidity adjustment facility corridor since April 2022, replacing the fixed-rate reverse repo.' }),
  ind({ code: 'IN.MSF.RATE', name: 'Marginal Standing Facility Rate', shortName: 'MSF', category: 'MONETARY', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 410, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Ceiling of the LAF corridor, normally 25bp above the repo rate.' }),
  ind({ code: 'IN.CRR', name: 'Cash Reserve Ratio', shortName: 'CRR', category: 'MONETARY', subCategory: 'Reserve Requirements', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 415, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.SLR', name: 'Statutory Liquidity Ratio', shortName: 'SLR', category: 'MONETARY', subCategory: 'Reserve Requirements', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 420, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.LAF.NET', name: 'Net LAF Position', shortName: 'Banking Liquidity', category: 'MONETARY', subCategory: 'Liquidity', unit: 'INR_CRORE', frequency: 'DAILY', decimals: 0, displayOrder: 425, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Net absorption (positive) or injection (negative) under the liquidity adjustment facility. The single best daily read on systemic liquidity.' }),
  ind({ code: 'IN.CALL.RATE', name: 'Weighted Average Call Rate', shortName: 'WACR', category: 'MONETARY', subCategory: 'Liquidity', unit: 'PERCENT', frequency: 'DAILY', decimals: 2, displayOrder: 430, sourceCode: 'CCIL', connector: 'baseline', description: 'The RBI’s operating target. Its spread to the repo rate reveals whether liquidity is in surplus or deficit.' }),
  ind({ code: 'IN.M0.GROWTH', name: 'Reserve Money (M0) Growth', shortName: 'M0 Growth', category: 'MONETARY', subCategory: 'Aggregates', unit: 'PERCENT_YOY', frequency: 'WEEKLY', decimals: 1, displayOrder: 435, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CURRENCY.CIRCULATION', name: 'Currency in Circulation', shortName: 'Currency in Circulation', category: 'MONETARY', subCategory: 'Aggregates', unit: 'INR_LAKH_CRORE', frequency: 'WEEKLY', decimals: 2, displayOrder: 440, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.OMO.NET', name: 'Net Open Market Operations', shortName: 'OMO Net', category: 'MONETARY', subCategory: 'Liquidity', unit: 'INR_CRORE', frequency: 'MONTHLY', decimals: 0, displayOrder: 445, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Net purchases (positive, liquidity-injecting) less sales of government securities by the RBI.' }),
  ind({ code: 'IN.REAL.REPO', name: 'Real Policy Rate', shortName: 'Real Repo', category: 'MONETARY', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'MONTHLY', decimals: 2, displayOrder: 450, sourceCode: 'DERIVED', connector: 'derived', description: 'Repo rate less headline CPI inflation. The RBI has signalled a comfort zone of roughly 1.0–1.5%.' }),

  // =========================================================================
  // BANKING
  // =========================================================================
  ind({ code: 'IN.DEPOSIT.GROWTH', name: 'Aggregate Deposit Growth (YoY)', shortName: 'Deposit Growth', category: 'BANKING', subCategory: 'Deposits', unit: 'PERCENT_YOY', frequency: 'FORTNIGHTLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 500, sourceCode: 'RBI_DBIE', connector: 'rbi-dbie', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.CD.RATIO', name: 'Credit–Deposit Ratio', shortName: 'CD Ratio', category: 'BANKING', subCategory: 'Balance Sheet', unit: 'PERCENT', frequency: 'FORTNIGHTLY', decimals: 1, displayOrder: 505, thresholdGreen: 75, thresholdAmber: 80, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Credit as a share of deposits. Above roughly 80% the system is funding loan growth from wholesale sources, which tightens liquidity.' }),
  ind({ code: 'IN.GNPA.RATIO', name: 'Gross NPA Ratio (SCBs)', shortName: 'GNPA', category: 'BANKING', subCategory: 'Asset Quality', unit: 'PERCENT', frequency: 'SEMI_ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 510, thresholdGreen: 3.5, thresholdAmber: 6.0, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Gross non-performing assets as a share of gross advances, from the RBI Financial Stability Report.' }),
  ind({ code: 'IN.NNPA.RATIO', name: 'Net NPA Ratio (SCBs)', shortName: 'NNPA', category: 'BANKING', subCategory: 'Asset Quality', unit: 'PERCENT', frequency: 'SEMI_ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 515, thresholdGreen: 1.0, thresholdAmber: 2.0, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.PCR', name: 'Provision Coverage Ratio', shortName: 'PCR', category: 'BANKING', subCategory: 'Asset Quality', unit: 'PERCENT', frequency: 'SEMI_ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 520, thresholdGreen: 70, thresholdAmber: 60, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CRAR', name: 'Capital Adequacy Ratio (CRAR)', shortName: 'CRAR', category: 'BANKING', subCategory: 'Capital', unit: 'PERCENT', frequency: 'SEMI_ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 525, thresholdGreen: 15, thresholdAmber: 12, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CASA.RATIO', name: 'CASA Ratio', shortName: 'CASA', category: 'BANKING', subCategory: 'Deposits', unit: 'PERCENT', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 530, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Current and savings account deposits as a share of total deposits — the cheapest funding banks have.' }),
  ind({ code: 'IN.CREDIT.RETAIL', name: 'Retail Credit Growth', shortName: 'Retail Credit', category: 'BANKING', subCategory: 'Sectoral Credit', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 535, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CREDIT.HOUSING', name: 'Housing Loan Growth', shortName: 'Housing Credit', category: 'BANKING', subCategory: 'Sectoral Credit', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 540, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CREDIT.MSME', name: 'MSME Credit Growth', shortName: 'MSME Credit', category: 'BANKING', subCategory: 'Sectoral Credit', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 545, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CREDIT.AGRICULTURE', name: 'Agriculture Credit Growth', shortName: 'Agri Credit', category: 'BANKING', subCategory: 'Sectoral Credit', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 550, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CREDIT.INDUSTRY', name: 'Industry Credit Growth', shortName: 'Industry Credit', category: 'BANKING', subCategory: 'Sectoral Credit', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 555, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CREDIT.SERVICES', name: 'Services Credit Growth', shortName: 'Services Credit', category: 'BANKING', subCategory: 'Sectoral Credit', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 560, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.NBFC.CREDIT.GROWTH', name: 'NBFC Credit Growth', shortName: 'NBFC Credit', category: 'BANKING', subCategory: 'NBFC', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', decimals: 1, displayOrder: 565, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.NBFC.GNPA', name: 'NBFC Gross NPA Ratio', shortName: 'NBFC GNPA', category: 'BANKING', subCategory: 'NBFC', unit: 'PERCENT', frequency: 'SEMI_ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 570, sourceCode: 'RBI_DBIE', connector: 'baseline' }),

  // =========================================================================
  // MARKETS
  // =========================================================================
  ind({ code: 'IN.BANKNIFTY', name: 'Nifty Bank', shortName: 'Bank Nifty', category: 'MARKETS', subCategory: 'Benchmarks', unit: 'POINTS', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 600, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.MIDCAP', name: 'Nifty Midcap 100', shortName: 'Midcap 100', category: 'MARKETS', subCategory: 'Benchmarks', unit: 'POINTS', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 605, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.SMALLCAP', name: 'Nifty Smallcap 100', shortName: 'Smallcap 100', category: 'MARKETS', subCategory: 'Benchmarks', unit: 'POINTS', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 610, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.IT', name: 'Nifty IT', shortName: 'Nifty IT', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 615, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.AUTO', name: 'Nifty Auto', shortName: 'Nifty Auto', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 620, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.PHARMA', name: 'Nifty Pharma', shortName: 'Nifty Pharma', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 625, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.FMCG', name: 'Nifty FMCG', shortName: 'Nifty FMCG', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 630, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.METAL', name: 'Nifty Metal', shortName: 'Nifty Metal', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 635, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.REALTY', name: 'Nifty Realty', shortName: 'Nifty Realty', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 640, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.ENERGY', name: 'Nifty Energy', shortName: 'Nifty Energy', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 645, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.PSUBANK', name: 'Nifty PSU Bank', shortName: 'PSU Bank', category: 'MARKETS', subCategory: 'Sectors', unit: 'POINTS', frequency: 'DAILY', decimals: 2, displayOrder: 650, sourceCode: 'NSE', connector: 'yahoo-finance', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.FII.NET', name: 'FII Net Equity Flow', shortName: 'FII Flow', category: 'MARKETS', subCategory: 'Flows', unit: 'INR_CRORE', frequency: 'DAILY', decimals: 0, displayOrder: 655, sourceCode: 'NSE', connector: 'nse', fallbackRefs: ['baseline'], description: 'Net cash-market purchases by foreign institutional investors. Sustained selling above ₹5,000 crore a day is a risk-off signal for the rupee.' }),
  ind({ code: 'IN.DII.NET', name: 'DII Net Equity Flow', shortName: 'DII Flow', category: 'MARKETS', subCategory: 'Flows', unit: 'INR_CRORE', frequency: 'DAILY', decimals: 0, displayOrder: 660, sourceCode: 'NSE', connector: 'nse', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.MARKET.CAP', name: 'NSE Total Market Capitalisation', shortName: 'Market Cap', category: 'MARKETS', subCategory: 'Valuation', unit: 'INR_LAKH_CRORE', frequency: 'DAILY', decimals: 1, displayOrder: 665, sourceCode: 'NSE', connector: 'baseline' }),
  ind({ code: 'IN.MCAP.GDP', name: 'Market Cap to GDP (Buffett Ratio)', shortName: 'MCap/GDP', category: 'MARKETS', subCategory: 'Valuation', unit: 'PERCENT', frequency: 'MONTHLY', decimals: 1, displayOrder: 670, thresholdGreen: 90, thresholdAmber: 120, sourceCode: 'DERIVED', connector: 'derived' }),
  ind({ code: 'IN.NIFTY.PE', name: 'Nifty 50 P/E', shortName: 'Nifty P/E', category: 'MARKETS', subCategory: 'Valuation', unit: 'RATIO', frequency: 'DAILY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 675, thresholdGreen: 20, thresholdAmber: 24, sourceCode: 'NSE', connector: 'nse', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.PB', name: 'Nifty 50 P/B', shortName: 'Nifty P/B', category: 'MARKETS', subCategory: 'Valuation', unit: 'RATIO', frequency: 'DAILY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 680, sourceCode: 'NSE', connector: 'nse', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.NIFTY.DIVYIELD', name: 'Nifty 50 Dividend Yield', shortName: 'Div Yield', category: 'MARKETS', subCategory: 'Valuation', unit: 'PERCENT', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 685, sourceCode: 'NSE', connector: 'nse', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.MARKET.BREADTH', name: 'Advance–Decline Ratio', shortName: 'A/D Ratio', category: 'MARKETS', subCategory: 'Breadth', unit: 'RATIO', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 690, thresholdGreen: 1.2, thresholdAmber: 0.8, sourceCode: 'NSE', connector: 'nse', fallbackRefs: ['baseline'] }),

  // =========================================================================
  // FIXED INCOME
  // =========================================================================
  ind({ code: 'IN.GSEC.2Y', name: '2-Year G-Sec Yield', shortName: '2Y', category: 'FIXED_INCOME', subCategory: 'Sovereign Curve', unit: 'PERCENT', frequency: 'DAILY', decimals: 3, displayOrder: 700, sourceCode: 'CCIL', connector: 'baseline' }),
  ind({ code: 'IN.GSEC.5Y', name: '5-Year G-Sec Yield', shortName: '5Y', category: 'FIXED_INCOME', subCategory: 'Sovereign Curve', unit: 'PERCENT', frequency: 'DAILY', decimals: 3, displayOrder: 705, sourceCode: 'CCIL', connector: 'baseline' }),
  ind({ code: 'IN.GSEC.30Y', name: '30-Year G-Sec Yield', shortName: '30Y', category: 'FIXED_INCOME', subCategory: 'Sovereign Curve', unit: 'PERCENT', frequency: 'DAILY', decimals: 3, displayOrder: 710, sourceCode: 'CCIL', connector: 'baseline' }),
  ind({ code: 'IN.TBILL.91D', name: '91-Day Treasury Bill Yield', shortName: '91D T-Bill', category: 'FIXED_INCOME', subCategory: 'Money Market', unit: 'PERCENT', frequency: 'WEEKLY', decimals: 3, displayOrder: 715, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.TBILL.364D', name: '364-Day Treasury Bill Yield', shortName: '364D T-Bill', category: 'FIXED_INCOME', subCategory: 'Money Market', unit: 'PERCENT', frequency: 'WEEKLY', decimals: 3, displayOrder: 720, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CURVE.10Y2Y', name: 'Yield Curve Slope (10Y − 2Y)', shortName: '10s2s', category: 'FIXED_INCOME', subCategory: 'Curve Shape', unit: 'BASIS_POINTS', frequency: 'DAILY', decimals: 0, displayOrder: 725, sourceCode: 'DERIVED', connector: 'derived', description: 'Term premium proxy. A flattening curve typically signals tightening liquidity or a growth downgrade.' }),
  ind({ code: 'IN.CORP.AAA.SPREAD', name: 'AAA Corporate Spread (10Y)', shortName: 'AAA Spread', category: 'FIXED_INCOME', subCategory: 'Credit', unit: 'BASIS_POINTS', frequency: 'WEEKLY', polarity: 'LOWER_IS_BETTER', decimals: 0, displayOrder: 730, thresholdGreen: 60, thresholdAmber: 100, sourceCode: 'CCIL', connector: 'baseline' }),
  ind({ code: 'IN.CORP.AA.SPREAD', name: 'AA Corporate Spread (10Y)', shortName: 'AA Spread', category: 'FIXED_INCOME', subCategory: 'Credit', unit: 'BASIS_POINTS', frequency: 'WEEKLY', polarity: 'LOWER_IS_BETTER', decimals: 0, displayOrder: 735, sourceCode: 'CCIL', connector: 'baseline' }),
  ind({ code: 'IN.GOVT.BORROWING.GROSS', name: 'Gross Market Borrowing', shortName: 'Gross Borrowing', category: 'FIXED_INCOME', subCategory: 'Supply', unit: 'INR_LAKH_CRORE', frequency: 'ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 740, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.REAL.10Y', name: 'Real 10Y Yield', shortName: 'Real 10Y', category: 'FIXED_INCOME', subCategory: 'Sovereign Curve', unit: 'PERCENT', frequency: 'MONTHLY', decimals: 2, displayOrder: 745, sourceCode: 'DERIVED', connector: 'derived' }),

  // =========================================================================
  // CURRENCY
  // =========================================================================
  ind({ code: 'IN.EURINR', name: 'EUR/INR', shortName: 'EURINR', category: 'CURRENCY', subCategory: 'Spot', unit: 'INR', frequency: 'DAILY', decimals: 3, displayOrder: 800, sourceCode: 'RBI_DBIE', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'] }),
  ind({ code: 'IN.GBPINR', name: 'GBP/INR', shortName: 'GBPINR', category: 'CURRENCY', subCategory: 'Spot', unit: 'INR', frequency: 'DAILY', decimals: 3, displayOrder: 805, sourceCode: 'RBI_DBIE', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'] }),
  ind({ code: 'IN.JPYINR', name: 'JPY/INR (per 100 yen)', shortName: 'JPYINR', category: 'CURRENCY', subCategory: 'Spot', unit: 'INR', frequency: 'DAILY', decimals: 3, displayOrder: 810, sourceCode: 'RBI_DBIE', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'] }),
  ind({ code: 'IN.REER', name: 'Real Effective Exchange Rate (40-currency)', shortName: 'REER', category: 'CURRENCY', subCategory: 'Valuation', unit: 'INDEX', frequency: 'MONTHLY', decimals: 2, displayOrder: 815, thresholdGreen: 102, thresholdAmber: 107, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'Trade-weighted rupee adjusted for relative inflation, base 2015-16=100. Readings above 105 indicate overvaluation on the RBI’s own metric.' }),
  ind({ code: 'IN.NEER', name: 'Nominal Effective Exchange Rate', shortName: 'NEER', category: 'CURRENCY', subCategory: 'Valuation', unit: 'INDEX', frequency: 'MONTHLY', decimals: 2, displayOrder: 820, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.FWD.PREMIUM.1Y', name: '1-Year USD/INR Forward Premium', shortName: '1Y Forward', category: 'CURRENCY', subCategory: 'Forwards', unit: 'PERCENT', frequency: 'DAILY', decimals: 2, displayOrder: 825, sourceCode: 'CCIL', connector: 'baseline', description: 'Annualised forward premium; a function of the rate differential and dollar funding conditions onshore.' }),
  ind({ code: 'IN.RESERVE.IMPORT.COVER', name: 'Import Cover of Reserves', shortName: 'Import Cover', category: 'CURRENCY', subCategory: 'Adequacy', unit: 'COUNT', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 830, thresholdGreen: 10, thresholdAmber: 8, sourceCode: 'DERIVED', connector: 'derived', description: 'Months of merchandise imports covered by reserves. Below eight months is the conventional warning line.' }),
  ind({ code: 'IN.FX.INTERVENTION.NET', name: 'RBI Net FX Intervention (Spot)', shortName: 'FX Intervention', category: 'CURRENCY', subCategory: 'Intervention', unit: 'USD_BILLION', frequency: 'MONTHLY', decimals: 2, displayOrder: 835, sourceCode: 'RBI_DBIE', connector: 'baseline' }),

  // =========================================================================
  // EXTERNAL SECTOR
  // =========================================================================
  ind({ code: 'IN.EXPORTS.MERCH', name: 'Merchandise Exports', shortName: 'Exports', category: 'EXTERNAL', subCategory: 'Trade', unit: 'USD_BILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 900, sourceCode: 'DGCIS', connector: 'baseline' }),
  ind({ code: 'IN.IMPORTS.MERCH', name: 'Merchandise Imports', shortName: 'Imports', category: 'EXTERNAL', subCategory: 'Trade', unit: 'USD_BILLION', frequency: 'MONTHLY', decimals: 2, displayOrder: 905, sourceCode: 'DGCIS', connector: 'baseline' }),
  ind({ code: 'IN.TRADE.BALANCE', name: 'Merchandise Trade Balance', shortName: 'Trade Balance', category: 'EXTERNAL', subCategory: 'Trade', unit: 'USD_BILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 910, thresholdGreen: -18, thresholdAmber: -25, sourceCode: 'DGCIS', connector: 'baseline' }),
  ind({ code: 'IN.EXPORTS.SERVICES', name: 'Services Exports', shortName: 'Services Exports', category: 'EXTERNAL', subCategory: 'Trade', unit: 'USD_BILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 915, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'The structural offset to the goods deficit — IT, business and financial services exports.' }),
  ind({ code: 'IN.OIL.IMPORTS', name: 'Crude Oil Imports (value)', shortName: 'Oil Imports', category: 'EXTERNAL', subCategory: 'Trade Composition', unit: 'USD_BILLION', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 920, sourceCode: 'PPAC', connector: 'baseline' }),
  ind({ code: 'IN.GOLD.IMPORTS', name: 'Gold Imports (value)', shortName: 'Gold Imports', category: 'EXTERNAL', subCategory: 'Trade Composition', unit: 'USD_BILLION', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 925, sourceCode: 'DGCIS', connector: 'baseline' }),
  ind({ code: 'IN.FDI.GROSS', name: 'Gross FDI Inflows', shortName: 'FDI Inflows', category: 'EXTERNAL', subCategory: 'Capital Account', unit: 'USD_BILLION', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 930, sourceCode: 'DPIIT', connector: 'baseline' }),
  ind({ code: 'IN.FPI.NET', name: 'Net FPI Flows', shortName: 'FPI Flows', category: 'EXTERNAL', subCategory: 'Capital Account', unit: 'USD_BILLION', frequency: 'MONTHLY', decimals: 2, displayOrder: 935, sourceCode: 'SEBI', connector: 'baseline' }),
  ind({ code: 'IN.EXTDEBT.USD', name: 'External Debt', shortName: 'External Debt', category: 'EXTERNAL', subCategory: 'Debt', unit: 'USD_BILLION', frequency: 'QUARTERLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 940, sourceCode: 'WORLD_BANK', connector: 'world-bank', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.EXTDEBT.PCT.GDP', name: 'External Debt to GDP', shortName: 'Ext Debt/GDP', category: 'EXTERNAL', subCategory: 'Debt', unit: 'PERCENT_OF_GDP', frequency: 'QUARTERLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 945, thresholdGreen: 20, thresholdAmber: 25, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.REMITTANCES', name: 'Private Transfer Receipts (Remittances)', shortName: 'Remittances', category: 'EXTERNAL', subCategory: 'Current Account', unit: 'USD_BILLION', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 950, sourceCode: 'RBI_DBIE', connector: 'baseline' }),

  // =========================================================================
  // GOVERNMENT FINANCE
  // =========================================================================
  ind({ code: 'IN.FISCAL.DEFICIT.YTD.PCT', name: 'Fiscal Deficit — % of Budget Estimate (YTD)', shortName: 'FD % of BE', category: 'FISCAL', subCategory: 'Deficit', unit: 'PERCENT', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 1000, sourceCode: 'MOF', connector: 'baseline', description: 'Cumulative fiscal deficit as a share of the full-year budget estimate, from the CGA monthly accounts.' }),
  ind({ code: 'IN.REVENUE.DEFICIT.PCT.GDP', name: 'Revenue Deficit', shortName: 'Revenue Deficit', category: 'FISCAL', subCategory: 'Deficit', unit: 'PERCENT_OF_GDP', frequency: 'ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1005, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.PRIMARY.DEFICIT.PCT.GDP', name: 'Primary Deficit', shortName: 'Primary Deficit', category: 'FISCAL', subCategory: 'Deficit', unit: 'PERCENT_OF_GDP', frequency: 'ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1010, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.GST.COLLECTION', name: 'Monthly GST Collection', shortName: 'GST', category: 'FISCAL', subCategory: 'Revenue', unit: 'INR_CRORE', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 1015, sourceCode: 'GSTN', connector: 'data-gov-in', fallbackRefs: ['baseline'], description: 'Gross GST revenue including CGST, SGST, IGST and cess. Released on the first of every month — the earliest high-frequency read on formal activity.' }),
  ind({ code: 'IN.DIRECT.TAX.YTD', name: 'Net Direct Tax Collection (YTD)', shortName: 'Direct Tax', category: 'FISCAL', subCategory: 'Revenue', unit: 'INR_LAKH_CRORE', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1020, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.CAPEX.YTD', name: 'Central Capital Expenditure (YTD)', shortName: 'Capex', category: 'FISCAL', subCategory: 'Expenditure', unit: 'INR_LAKH_CRORE', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1025, sourceCode: 'MOF', connector: 'baseline', description: 'Union capital outlay. The composition of the deficit matters as much as its size — capex-led deficits are growth-supportive.' }),
  ind({ code: 'IN.TOTAL.EXPENDITURE', name: 'Total Central Expenditure (YTD)', shortName: 'Total Spend', category: 'FISCAL', subCategory: 'Expenditure', unit: 'INR_LAKH_CRORE', frequency: 'MONTHLY', decimals: 2, displayOrder: 1030, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.DISINVESTMENT', name: 'Disinvestment Receipts (YTD)', shortName: 'Disinvestment', category: 'FISCAL', subCategory: 'Revenue', unit: 'INR_CRORE', frequency: 'MONTHLY', decimals: 0, displayOrder: 1035, sourceCode: 'MOF', connector: 'baseline' }),
  ind({ code: 'IN.DEBT.GDP', name: 'General Government Debt to GDP', shortName: 'Debt/GDP', category: 'FISCAL', subCategory: 'Debt', unit: 'PERCENT_OF_GDP', frequency: 'ANNUAL', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 1040, thresholdGreen: 70, thresholdAmber: 85, sourceCode: 'IMF', connector: 'baseline' }),

  // =========================================================================
  // MANUFACTURING
  // =========================================================================
  ind({ code: 'IN.IIP.INDEX', name: 'IIP Index Level', shortName: 'IIP Index', category: 'MANUFACTURING', subCategory: 'Output', unit: 'INDEX', frequency: 'MONTHLY', decimals: 1, displayOrder: 1100, sourceCode: 'MOSPI', connector: 'data-gov-in', fallbackRefs: ['baseline'] }),
  ind({ code: 'IN.IIP.MANUFACTURING', name: 'IIP — Manufacturing (YoY)', shortName: 'IIP Mfg', category: 'MANUFACTURING', subCategory: 'Output', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1105, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.IIP.MINING', name: 'IIP — Mining (YoY)', shortName: 'IIP Mining', category: 'MANUFACTURING', subCategory: 'Output', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 1110, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.IIP.ELECTRICITY', name: 'IIP — Electricity (YoY)', shortName: 'IIP Power', category: 'MANUFACTURING', subCategory: 'Output', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 1115, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.IIP.CAPITAL.GOODS', name: 'IIP — Capital Goods (YoY)', shortName: 'Capital Goods', category: 'MANUFACTURING', subCategory: 'Use-based', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1120, sourceCode: 'MOSPI', connector: 'baseline', description: 'The cleanest monthly proxy for the private investment cycle.' }),
  ind({ code: 'IN.IIP.CONSUMER.DURABLES', name: 'IIP — Consumer Durables (YoY)', shortName: 'Cons Durables', category: 'MANUFACTURING', subCategory: 'Use-based', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1125, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.IIP.CONSUMER.NONDURABLES', name: 'IIP — Consumer Non-durables (YoY)', shortName: 'Cons Non-durables', category: 'MANUFACTURING', subCategory: 'Use-based', unit: 'PERCENT_YOY', frequency: 'MONTHLY', decimals: 1, displayOrder: 1130, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CORE.INDUSTRIES', name: 'Eight Core Industries (YoY)', shortName: 'Core Sector', category: 'MANUFACTURING', subCategory: 'Output', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1135, thresholdGreen: 5, thresholdAmber: 2, sourceCode: 'MOSPI', connector: 'baseline', description: 'Coal, crude, natural gas, refinery products, fertilisers, steel, cement and electricity — 40.3% of the IIP.' }),
  ind({ code: 'IN.CAPACITY.UTILISATION', name: 'Manufacturing Capacity Utilisation', shortName: 'Capacity Util', category: 'MANUFACTURING', subCategory: 'Surveys', unit: 'PERCENT', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1140, thresholdGreen: 75, thresholdAmber: 70, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'From the RBI OBICUS survey. Above roughly 75% firms typically begin adding capacity.' }),
  ind({ code: 'IN.STEEL.PRODUCTION', name: 'Crude Steel Production', shortName: 'Steel Output', category: 'MANUFACTURING', subCategory: 'Physical Output', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1145, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CEMENT.PRODUCTION', name: 'Cement Production', shortName: 'Cement Output', category: 'MANUFACTURING', subCategory: 'Physical Output', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1150, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.RAIL.FREIGHT', name: 'Railway Freight Loading', shortName: 'Rail Freight', category: 'MANUFACTURING', subCategory: 'Logistics', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1155, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.PORT.TRAFFIC', name: 'Major Port Cargo Traffic', shortName: 'Port Traffic', category: 'MANUFACTURING', subCategory: 'Logistics', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1160, sourceCode: 'MOSPI', connector: 'baseline' }),

  // =========================================================================
  // CONSUMPTION
  // =========================================================================
  ind({ code: 'IN.UPI.VALUE', name: 'UPI Transaction Value', shortName: 'UPI Value', category: 'CONSUMPTION', subCategory: 'Digital Payments', unit: 'INR_LAKH_CRORE', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1200, sourceCode: 'NPCI', connector: 'baseline', description: 'The highest-frequency read on retail transaction activity in the formal economy.' }),
  ind({ code: 'IN.UPI.VOLUME', name: 'UPI Transaction Volume', shortName: 'UPI Volume', category: 'CONSUMPTION', subCategory: 'Digital Payments', unit: 'MILLION_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 1205, sourceCode: 'NPCI', connector: 'baseline' }),
  ind({ code: 'IN.FASTAG.VALUE', name: 'FASTag Toll Collection', shortName: 'FASTag', category: 'CONSUMPTION', subCategory: 'Mobility', unit: 'INR_CRORE', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 1210, sourceCode: 'NPCI', connector: 'baseline', description: 'Electronic toll receipts, a direct proxy for road freight and personal mobility.' }),
  ind({ code: 'IN.AUTO.SALES.PV', name: 'Passenger Vehicle Sales', shortName: 'PV Sales', category: 'CONSUMPTION', subCategory: 'Autos', unit: 'THOUSAND_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1215, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.AUTO.SALES.2W', name: 'Two-Wheeler Sales', shortName: '2W Sales', category: 'CONSUMPTION', subCategory: 'Autos', unit: 'THOUSAND_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 1220, sourceCode: 'MOSPI', connector: 'baseline', description: 'The best available read on rural and lower-income demand.' }),
  ind({ code: 'IN.AUTO.SALES.CV', name: 'Commercial Vehicle Sales', shortName: 'CV Sales', category: 'CONSUMPTION', subCategory: 'Autos', unit: 'THOUSAND_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1225, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.AIR.PASSENGERS', name: 'Domestic Air Passenger Traffic', shortName: 'Air Traffic', category: 'CONSUMPTION', subCategory: 'Mobility', unit: 'MILLION_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1230, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CREDIT.CARD.SPEND', name: 'Credit Card Spending', shortName: 'Card Spend', category: 'CONSUMPTION', subCategory: 'Digital Payments', unit: 'INR_CRORE', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 1235, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.CONSUMER.CONFIDENCE', name: 'Consumer Confidence Index (Current Situation)', shortName: 'Consumer Confidence', category: 'CONSUMPTION', subCategory: 'Surveys', unit: 'INDEX', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1240, thresholdGreen: 100, thresholdAmber: 90, sourceCode: 'RBI_DBIE', connector: 'baseline', description: 'RBI Consumer Confidence Survey. A reading of 100 separates optimism from pessimism.' }),
  ind({ code: 'IN.GST.EWAY.BILLS', name: 'E-way Bills Generated', shortName: 'E-way Bills', category: 'CONSUMPTION', subCategory: 'Goods Movement', unit: 'MILLION_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1245, sourceCode: 'GSTN', connector: 'baseline' }),

  // =========================================================================
  // LABOUR
  // =========================================================================
  ind({ code: 'IN.UNEMPLOYMENT.PLFS', name: 'Unemployment Rate (PLFS, CWS)', shortName: 'Unemployment', category: 'LABOUR', subCategory: 'Employment', unit: 'PERCENT', frequency: 'QUARTERLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 1300, thresholdGreen: 6, thresholdAmber: 8, sourceCode: 'MOSPI', connector: 'baseline', description: 'Current Weekly Status unemployment rate for urban areas from the Periodic Labour Force Survey.' }),
  ind({ code: 'IN.LFPR.PLFS', name: 'Labour Force Participation Rate', shortName: 'LFPR', category: 'LABOUR', subCategory: 'Employment', unit: 'PERCENT', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1305, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.WPR.PLFS', name: 'Worker Population Ratio', shortName: 'WPR', category: 'LABOUR', subCategory: 'Employment', unit: 'PERCENT', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1310, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.EPFO.ADDITIONS', name: 'Net EPFO Payroll Additions', shortName: 'EPFO Payroll', category: 'LABOUR', subCategory: 'Formalisation', unit: 'MILLION_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1315, sourceCode: 'EPFO', connector: 'baseline', description: 'Net new subscribers to the Employees Provident Fund — the standard proxy for formal job creation.' }),
  ind({ code: 'IN.RURAL.WAGE.GROWTH', name: 'Rural Wage Growth (nominal)', shortName: 'Rural Wages', category: 'LABOUR', subCategory: 'Wages', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1320, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.MGNREGA.DEMAND', name: 'MGNREGA Work Demand (households)', shortName: 'MGNREGA Demand', category: 'LABOUR', subCategory: 'Rural Distress', unit: 'MILLION_UNITS', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1325, sourceCode: 'MOSPI', connector: 'baseline', description: 'Households demanding guaranteed rural employment — a counter-cyclical distress signal.' }),

  // =========================================================================
  // HOUSING
  // =========================================================================
  ind({ code: 'IN.HOUSING.PRICE.INDEX', name: 'RBI House Price Index (YoY)', shortName: 'House Prices', category: 'HOUSING', subCategory: 'Prices', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', decimals: 1, displayOrder: 1400, sourceCode: 'RBI_DBIE', connector: 'baseline' }),
  ind({ code: 'IN.NHB.RESIDEX', name: 'NHB RESIDEX (composite)', shortName: 'RESIDEX', category: 'HOUSING', subCategory: 'Prices', unit: 'INDEX', frequency: 'QUARTERLY', decimals: 1, displayOrder: 1405, sourceCode: 'NHB', connector: 'baseline' }),
  ind({ code: 'IN.HOME.SALES', name: 'Residential Sales — Top 8 Cities', shortName: 'Home Sales', category: 'HOUSING', subCategory: 'Volumes', unit: 'THOUSAND_UNITS', frequency: 'QUARTERLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1410, sourceCode: 'NHB', connector: 'baseline' }),
  ind({ code: 'IN.HOME.LAUNCHES', name: 'New Residential Launches', shortName: 'New Launches', category: 'HOUSING', subCategory: 'Volumes', unit: 'THOUSAND_UNITS', frequency: 'QUARTERLY', decimals: 1, displayOrder: 1415, sourceCode: 'NHB', connector: 'baseline' }),
  ind({ code: 'IN.HOME.INVENTORY.MONTHS', name: 'Unsold Inventory Overhang', shortName: 'Inventory', category: 'HOUSING', subCategory: 'Volumes', unit: 'COUNT', frequency: 'QUARTERLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 1420, thresholdGreen: 18, thresholdAmber: 24, sourceCode: 'NHB', connector: 'baseline', description: 'Months of sales required to clear unsold stock across the top eight cities.' }),
  ind({ code: 'IN.MORTGAGE.RATE', name: 'Average Home Loan Rate', shortName: 'Mortgage Rate', category: 'HOUSING', subCategory: 'Financing', unit: 'PERCENT', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1425, sourceCode: 'RBI_DBIE', connector: 'baseline' }),

  // =========================================================================
  // AGRICULTURE
  // =========================================================================
  ind({ code: 'IN.MONSOON.RAINFALL.DEV', name: 'Monsoon Rainfall Departure from Normal', shortName: 'Monsoon', category: 'AGRICULTURE', subCategory: 'Weather', unit: 'PERCENT', frequency: 'WEEKLY', decimals: 1, displayOrder: 1500, thresholdGreen: 0, thresholdAmber: -10, sourceCode: 'IMD', connector: 'baseline', description: 'Cumulative south-west monsoon rainfall versus the long period average. A deficit beyond 10% pressures food inflation and rural demand.' }),
  ind({ code: 'IN.RESERVOIR.LEVEL', name: 'Reservoir Storage (% of capacity)', shortName: 'Reservoirs', category: 'AGRICULTURE', subCategory: 'Weather', unit: 'PERCENT', frequency: 'WEEKLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1505, thresholdGreen: 60, thresholdAmber: 40, sourceCode: 'CWC', connector: 'baseline' }),
  ind({ code: 'IN.KHARIF.SOWING', name: 'Kharif Sowing Area (YoY)', shortName: 'Kharif Sowing', category: 'AGRICULTURE', subCategory: 'Sowing', unit: 'PERCENT_YOY', frequency: 'WEEKLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1510, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.RABI.SOWING', name: 'Rabi Sowing Area (YoY)', shortName: 'Rabi Sowing', category: 'AGRICULTURE', subCategory: 'Sowing', unit: 'PERCENT_YOY', frequency: 'WEEKLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1515, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.FOODGRAIN.PRODUCTION', name: 'Foodgrain Production', shortName: 'Foodgrain', category: 'AGRICULTURE', subCategory: 'Output', unit: 'TONNES_MILLION', frequency: 'ANNUAL', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1520, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.MSP.WHEAT', name: 'Minimum Support Price — Wheat', shortName: 'MSP Wheat', category: 'AGRICULTURE', subCategory: 'Policy', unit: 'INR', frequency: 'ANNUAL', decimals: 0, displayOrder: 1525, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.MSP.RICE', name: 'Minimum Support Price — Paddy (Common)', shortName: 'MSP Paddy', category: 'AGRICULTURE', subCategory: 'Policy', unit: 'INR', frequency: 'ANNUAL', decimals: 0, displayOrder: 1530, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.FERTILISER.SALES', name: 'Fertiliser Sales', shortName: 'Fertiliser', category: 'AGRICULTURE', subCategory: 'Inputs', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1535, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.TRACTOR.SALES', name: 'Tractor Sales', shortName: 'Tractor Sales', category: 'AGRICULTURE', subCategory: 'Rural Demand', unit: 'THOUSAND_UNITS', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1540, sourceCode: 'MOSPI', connector: 'baseline', description: 'The canonical rural demand indicator, closely watched alongside two-wheeler sales.' }),

  // =========================================================================
  // ENERGY
  // =========================================================================
  ind({ code: 'IN.POWER.GENERATION', name: 'Electricity Generation', shortName: 'Power Gen', category: 'ENERGY', subCategory: 'Electricity', unit: 'TERAWATT_HOUR', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1600, sourceCode: 'CEA', connector: 'baseline' }),
  ind({ code: 'IN.POWER.PEAK.DEMAND', name: 'Peak Power Demand Met', shortName: 'Peak Demand', category: 'ENERGY', subCategory: 'Electricity', unit: 'MEGAWATT', frequency: 'MONTHLY', decimals: 0, displayOrder: 1605, sourceCode: 'CEA', connector: 'baseline' }),
  ind({ code: 'IN.RENEWABLE.CAPACITY', name: 'Installed Renewable Capacity', shortName: 'Renewables', category: 'ENERGY', subCategory: 'Capacity', unit: 'MEGAWATT', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 0, displayOrder: 1610, sourceCode: 'CEA', connector: 'baseline' }),
  ind({ code: 'IN.COAL.PRODUCTION', name: 'Coal Production', shortName: 'Coal Output', category: 'ENERGY', subCategory: 'Fuels', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1615, sourceCode: 'MOSPI', connector: 'baseline' }),
  ind({ code: 'IN.CRUDE.IMPORT.VOLUME', name: 'Crude Oil Import Volume', shortName: 'Crude Imports', category: 'ENERGY', subCategory: 'Oil & Gas', unit: 'TONNES_MILLION', frequency: 'MONTHLY', decimals: 2, displayOrder: 1620, sourceCode: 'PPAC', connector: 'baseline' }),
  ind({ code: 'IN.PETROL.CONSUMPTION', name: 'Petrol Consumption', shortName: 'Petrol Demand', category: 'ENERGY', subCategory: 'Fuels', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1625, sourceCode: 'PPAC', connector: 'baseline' }),
  ind({ code: 'IN.DIESEL.CONSUMPTION', name: 'Diesel Consumption', shortName: 'Diesel Demand', category: 'ENERGY', subCategory: 'Fuels', unit: 'TONNES_MILLION', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1630, sourceCode: 'PPAC', connector: 'baseline', description: 'Diesel is roughly 40% of Indian petroleum consumption and tracks freight and industrial activity closely.' }),
  ind({ code: 'IN.CRUDE.BASKET', name: 'Indian Crude Basket Price', shortName: 'Crude Basket', category: 'ENERGY', subCategory: 'Oil & Gas', unit: 'USD', frequency: 'DAILY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1635, thresholdGreen: 75, thresholdAmber: 90, sourceCode: 'PPAC', connector: 'baseline', description: 'The sour/sweet blend India actually imports. Every US$10 move is worth roughly 0.4% of GDP on the current account.' }),

  // =========================================================================
  // GLOBAL MONITOR
  // =========================================================================
  ind({ code: 'US.FEDFUNDS', name: 'US Federal Funds Target (Upper)', shortName: 'Fed Funds', category: 'GLOBAL', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 1700, sourceCode: 'FRED', connector: 'fred', fallbackRefs: ['baseline'], description: 'Sets the global risk-free rate. A hawkish Fed tightens dollar liquidity and pressures Indian portfolio flows.' }),
  ind({ code: 'EU.ECB.DEPO', name: 'ECB Deposit Facility Rate', shortName: 'ECB Rate', category: 'GLOBAL', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 1705, sourceCode: 'FRED', connector: 'fred', fallbackRefs: ['baseline'] }),
  ind({ code: 'UK.BOE.RATE', name: 'Bank of England Bank Rate', shortName: 'BoE Rate', category: 'GLOBAL', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'IRREGULAR', decimals: 2, displayOrder: 1710, sourceCode: 'FRED', connector: 'fred', fallbackRefs: ['baseline'] }),
  ind({ code: 'CN.PBOC.LPR', name: 'PBOC 1-Year Loan Prime Rate', shortName: 'PBOC LPR', category: 'GLOBAL', subCategory: 'Policy Rates', unit: 'PERCENT', frequency: 'MONTHLY', decimals: 2, displayOrder: 1715, sourceCode: 'TRADING_ECONOMICS', connector: 'baseline' }),
  ind({ code: 'US.CPI.YOY', name: 'US CPI Inflation', shortName: 'US CPI', category: 'GLOBAL', subCategory: 'United States', unit: 'PERCENT_YOY', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 1720, sourceCode: 'FRED', connector: 'baseline' }),
  ind({ code: 'US.NFP.CHANGE', name: 'US Nonfarm Payrolls (change)', shortName: 'US Payrolls', category: 'GLOBAL', subCategory: 'United States', unit: 'THOUSAND_UNITS', frequency: 'MONTHLY', decimals: 0, displayOrder: 1725, sourceCode: 'FRED', connector: 'baseline' }),
  ind({ code: 'US.10Y', name: 'US 10-Year Treasury Yield', shortName: 'UST 10Y', category: 'GLOBAL', subCategory: 'United States', unit: 'PERCENT', frequency: 'DAILY', decimals: 3, displayOrder: 1730, sourceCode: 'FRED', connector: 'fred', fallbackRefs: ['yahoo-finance', 'baseline'], description: 'The global discount rate. The India–US 10-year spread drives foreign portfolio allocation to Indian debt.' }),
  ind({ code: 'US.UNEMPLOYMENT', name: 'US Unemployment Rate', shortName: 'US Unemp', category: 'GLOBAL', subCategory: 'United States', unit: 'PERCENT', frequency: 'MONTHLY', polarity: 'LOWER_IS_BETTER', decimals: 1, displayOrder: 1735, sourceCode: 'FRED', connector: 'fred', fallbackRefs: ['baseline'] }),
  ind({ code: 'CN.GDP.GROWTH', name: 'China Real GDP Growth', shortName: 'China GDP', category: 'GLOBAL', subCategory: 'China', unit: 'PERCENT_YOY', frequency: 'QUARTERLY', decimals: 1, displayOrder: 1740, sourceCode: 'TRADING_ECONOMICS', connector: 'baseline' }),
  ind({ code: 'GLOBAL.OIL.BRENT', name: 'Brent Crude', shortName: 'Brent', category: 'GLOBAL', subCategory: 'Commodities', unit: 'USD', frequency: 'DAILY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1745, thresholdGreen: 75, thresholdAmber: 90, sourceCode: 'STOOQ', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'fred', 'baseline'] }),
  ind({ code: 'GLOBAL.GOLD.USD', name: 'Gold (US$/oz)', shortName: 'Gold', category: 'GLOBAL', subCategory: 'Commodities', unit: 'USD', frequency: 'DAILY', decimals: 2, displayOrder: 1750, sourceCode: 'WGC', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'] }),
  ind({ code: 'GLOBAL.COPPER', name: 'Copper (US$/lb)', shortName: 'Copper', category: 'GLOBAL', subCategory: 'Commodities', unit: 'USD', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 3, displayOrder: 1755, sourceCode: 'STOOQ', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'], description: 'Dr. Copper — the market’s favourite read on global industrial demand.' }),
  ind({ code: 'GLOBAL.DXY', name: 'US Dollar Index', shortName: 'DXY', category: 'GLOBAL', subCategory: 'Currencies', unit: 'INDEX', frequency: 'DAILY', polarity: 'LOWER_IS_BETTER', decimals: 2, displayOrder: 1760, sourceCode: 'STOOQ', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'fred', 'baseline'] }),
  ind({ code: 'GLOBAL.BALTIC.DRY', name: 'Baltic Dry Index', shortName: 'Baltic Dry', category: 'GLOBAL', subCategory: 'Shipping', unit: 'POINTS', frequency: 'DAILY', decimals: 0, displayOrder: 1765, sourceCode: 'TRADING_ECONOMICS', connector: 'baseline', description: 'Dry bulk freight rates — a real-time, unhedgeable read on global goods trade.' }),
  ind({ code: 'GLOBAL.PMI.MANUFACTURING', name: 'Global Manufacturing PMI', shortName: 'Global PMI', category: 'GLOBAL', subCategory: 'Activity', unit: 'INDEX', frequency: 'MONTHLY', polarity: 'HIGHER_IS_BETTER', decimals: 1, displayOrder: 1770, thresholdGreen: 52, thresholdAmber: 50, sourceCode: 'SP_GLOBAL', connector: 'baseline' }),
  ind({ code: 'US.SP500', name: 'S&P 500', shortName: 'S&P 500', category: 'GLOBAL', subCategory: 'Equities', unit: 'POINTS', frequency: 'DAILY', polarity: 'HIGHER_IS_BETTER', decimals: 2, displayOrder: 1775, sourceCode: 'YAHOO', connector: 'yahoo-finance', fallbackRefs: ['stooq', 'baseline'] }),
  ind({ code: 'IN.US.SPREAD.10Y', name: 'India–US 10Y Spread', shortName: 'IN–US Spread', category: 'GLOBAL', subCategory: 'Cross-Asset', unit: 'BASIS_POINTS', frequency: 'DAILY', decimals: 0, displayOrder: 1780, sourceCode: 'DERIVED', connector: 'derived', description: 'The carry available to foreign investors in Indian government bonds. Compression historically precedes FPI debt outflows.' }),
];

export const INDICATOR_BY_CODE = new Map(INDICATORS.map((i) => [i.code, i]));

/** Codes whose values are computed from other series rather than fetched. */
export const DERIVED_CODES = INDICATORS.filter((i) => i.connector === 'derived').map((i) => i.code);
