import type {
  Category,
  Frequency,
  NewsCategory,
  Polarity,
  ReleaseImportance,
  SourceTier,
  Unit,
} from '@prisma/client';

import type { SeriesPoint, SeriesStats } from '@/lib/analytics';

/**
 * Wire contracts shared by the API routes and the React client.
 *
 * These are hand-written rather than inferred from Prisma so the transport
 * shape is stable when the schema changes: dates are ISO strings, Decimals are
 * numbers, and nothing internal (ids of joined rows, connector names) leaks
 * unless the UI actually renders it.
 */

export type TrafficLight = 'green' | 'amber' | 'red' | 'grey';

export interface SourceInfo {
  code: string;
  name: string;
  shortName: string;
  tier: SourceTier;
  homepage: string | null;
  datasetUrl: string | null;
  licence: string | null;
}

export interface IndicatorMeta {
  code: string;
  name: string;
  shortName: string;
  description: string | null;
  methodology: string | null;
  category: Category;
  subCategory: string | null;
  unit: Unit;
  unitLabel: string;
  frequency: Frequency;
  frequencyLabel: string;
  polarity: Polarity;
  decimals: number;
  isKeyIndicator: boolean;
  displayOrder: number;
  thresholdGreen: number | null;
  thresholdAmber: number | null;
  source: SourceInfo;
  lastObservedAt: string | null;
  lastRefreshedAt: string | null;
  nextReleaseAt: string | null;
  /** True when the newest observation came from the bundled reference dataset. */
  isReferenceData: boolean;
}

/** One executive-summary tile. */
export interface IndicatorCard {
  meta: IndicatorMeta;
  stats: SeriesStats;
  status: TrafficLight;
  /** Short sentence explaining the traffic light, shown on hover. */
  statusReason: string;
  /** Trailing window used for the card sparkline. */
  sparkline: SeriesPoint[];
  /** Formatted strings so the client renders identically to the server. */
  display: {
    value: string;
    previous: string;
    change: string;
    changePercent: string;
    period: string;
  };
}

export interface SeriesResponse {
  meta: IndicatorMeta;
  points: SeriesPoint[];
  stats: SeriesStats;
  /** Applied transform, echoed so the client can label the axis. */
  transform: string;
  range: string;
  forecast?: (SeriesPoint & { lower: number; upper: number })[];
}

export interface SectionPayload {
  key: string;
  title: string;
  subtitle: string;
  cards: IndicatorCard[];
  groups: { name: string; codes: string[] }[];
  generatedAt: string;
}

export interface DashboardPayload {
  cards: IndicatorCard[];
  asOf: string;
  /** Cross-cutting read on the macro stance, computed from the key indicators. */
  regime: {
    growth: TrafficLight;
    inflation: TrafficLight;
    external: TrafficLight;
    financial: TrafficLight;
    fiscal: TrafficLight;
    summary: string;
  };
  marketSnapshot: IndicatorCard[];
  upcoming: CalendarEvent[];
  staleness: { code: string; shortName: string; lastObservedAt: string | null; daysOld: number }[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  region: string;
  indicatorCode: string | null;
  scheduledAt: string;
  period: string | null;
  importance: ReleaseImportance;
  consensus: number | null;
  previous: number | null;
  actual: number | null;
  unitLabel: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  notes: string | null;
  /** True when `scheduledAt` is in the past. */
  released: boolean;
}

export interface NewsItemPayload {
  id: string;
  headline: string;
  url: string;
  sourceName: string;
  category: NewsCategory;
  publishedAt: string;
  summary: string | null;
  sentiment: number | null;
  relatedIndicators: string[];
}

export interface AlertPayload {
  id: string;
  name: string;
  indicatorCode: string;
  indicatorName: string;
  operator: string;
  threshold: number;
  lookback: number;
  status: string;
  lastTriggeredAt: string | null;
  lastValue: number | null;
  currentValue: number | null;
  /** How far the current reading is from firing, in the series' own units. */
  distance: number | null;
}

export interface AlertEventPayload {
  id: string;
  alertId: string;
  alertName: string;
  indicatorCode: string;
  triggeredAt: string;
  value: number;
  previous: number | null;
  message: string;
  acknowledged: boolean;
}

export interface ComparisonSide {
  code: string;
  shortName: string;
  unitLabel: string;
  /** Publication frequency, needed to resample before any client-side join. */
  frequency: Frequency;
  points: SeriesPoint[];
}

export interface ComparisonResponse {
  a: ComparisonSide;
  b: ComparisonSide;
  correlation: number | null;
  regression: {
    slope: number;
    intercept: number;
    r2: number;
    tStat: number;
    n: number;
  } | null;
  leadLag: { lag: number; correlation: number }[];
  /** Lag with the strongest absolute correlation; positive means `a` leads. */
  bestLag: { lag: number; correlation: number } | null;
}

export interface EtlStatusPayload {
  connector: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  rowsWritten: number;
  seriesSucceeded: number;
  seriesAttempted: number;
  resolvedVia: string | null;
  error: string | null;
}

export interface ApiError {
  error: string;
  detail?: string;
}
