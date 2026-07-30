import type { Polarity } from '@prisma/client';

import type { SeriesStats } from '@/lib/analytics';
import { formatNumber } from '@/lib/format';
import type { TrafficLight } from '@/types/api';

/**
 * Traffic-light evaluation.
 *
 * Two mechanisms, in priority order:
 *
 *   1. Explicit thresholds on the indicator. These encode a desk convention —
 *      CPI green below 4%, amber to 6%, red beyond — and always win when set.
 *   2. Distributional fallback. Without thresholds, the reading is scored
 *      against its own history: beyond one standard deviation in the
 *      unfavourable direction is amber, beyond two is red. This gives every
 *      series a defensible status without inventing economic judgements.
 *
 * A `NEUTRAL` polarity series with no thresholds stays grey: there is no
 * meaningful "good" direction for, say, the Nifty P/B without a house view.
 */

export interface StatusEvaluation {
  status: TrafficLight;
  reason: string;
}

function withinThresholds(
  value: number,
  polarity: Polarity,
  green: number,
  amber: number,
  decimals: number,
  unitSuffix: string,
): StatusEvaluation {
  const fmt = (v: number) => `${formatNumber(v, decimals)}${unitSuffix}`;

  if (polarity === 'LOWER_IS_BETTER') {
    if (value <= green) return { status: 'green', reason: `At or below the ${fmt(green)} comfort threshold.` };
    if (value <= amber) return { status: 'amber', reason: `Above ${fmt(green)} but within the ${fmt(amber)} tolerance ceiling.` };
    return { status: 'red', reason: `Above the ${fmt(amber)} tolerance ceiling.` };
  }

  if (polarity === 'HIGHER_IS_BETTER') {
    if (value >= green) return { status: 'green', reason: `At or above the ${fmt(green)} comfort threshold.` };
    if (value >= amber) return { status: 'amber', reason: `Below ${fmt(green)} but holding above the ${fmt(amber)} floor.` };
    return { status: 'red', reason: `Below the ${fmt(amber)} floor.` };
  }

  // Neutral polarity with thresholds: treat the band as a corridor.
  const lower = Math.min(green, amber);
  const upper = Math.max(green, amber);
  if (value >= lower && value <= upper) {
    return { status: 'green', reason: `Inside the ${fmt(lower)}–${fmt(upper)} corridor.` };
  }
  return { status: 'amber', reason: `Outside the ${fmt(lower)}–${fmt(upper)} corridor.` };
}

function fromDistribution(stats: SeriesStats, polarity: Polarity): StatusEvaluation {
  const z = stats.zScore;
  if (z === null || !Number.isFinite(z) || stats.observations < 12) {
    return { status: 'grey', reason: 'Not enough history to score this reading.' };
  }

  // Signed so that positive always means "worse".
  const adverse = polarity === 'LOWER_IS_BETTER' ? z : polarity === 'HIGHER_IS_BETTER' ? -z : Math.abs(z);
  const magnitude = `${Math.abs(z).toFixed(1)}σ from its own mean`;

  if (adverse >= 2) return { status: 'red', reason: `Unfavourable extreme — ${magnitude}.` };
  if (adverse >= 1) return { status: 'amber', reason: `Drifting unfavourably — ${magnitude}.` };
  if (adverse <= -1) return { status: 'green', reason: `Favourable versus history — ${magnitude}.` };
  return { status: 'green', reason: `Close to its historical norm — ${magnitude}.` };
}

export function evaluateStatus(
  stats: SeriesStats,
  opts: {
    polarity: Polarity;
    thresholdGreen: number | null;
    thresholdAmber: number | null;
    decimals: number;
    unitSuffix?: string;
  },
): StatusEvaluation {
  if (stats.latest === null) {
    return { status: 'grey', reason: 'No observations available.' };
  }

  if (opts.thresholdGreen !== null && opts.thresholdAmber !== null) {
    return withinThresholds(
      stats.latest,
      opts.polarity,
      opts.thresholdGreen,
      opts.thresholdAmber,
      opts.decimals,
      opts.unitSuffix ?? '',
    );
  }

  if (opts.polarity === 'NEUTRAL') {
    return { status: 'grey', reason: 'Directional judgement not applicable to this series.' };
  }

  return fromDistribution(stats, opts.polarity);
}

/** Worst status across a set — used for the regime strip on the exec board. */
export function worstStatus(statuses: readonly TrafficLight[]): TrafficLight {
  const rank: Record<TrafficLight, number> = { grey: 0, green: 1, amber: 2, red: 3 };
  let worst: TrafficLight = 'grey';
  for (const s of statuses) if (rank[s] > rank[worst]) worst = s;
  return worst;
}
