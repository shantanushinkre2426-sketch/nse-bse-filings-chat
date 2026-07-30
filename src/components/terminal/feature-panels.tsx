'use client';

import * as React from 'react';

import {
  ContributionChart,
  Heatmap,
  YieldCurveChart,
  type Contribution,
  type CurvePoint,
} from '@/components/charts/specialised';
import { Panel, PanelHeader } from '@/components/ui/primitives';
import { useMultiSeries } from '@/hooks/use-terminal';
import { formatValue } from '@/lib/format';
import type { SeriesResponse } from '@/types/api';

/**
 * Section-specific analytics that a generic card grid cannot express.
 *
 * Each section may declare one feature panel, rendered above its groups. These
 * are the views an analyst would actually draw by hand: the curve, the
 * inflation contribution split, and the sector heatmap.
 */

// ---------------------------------------------------------------------------
// Yield curve
// ---------------------------------------------------------------------------

const CURVE_TENORS: { code: string; tenor: number; label: string }[] = [
  { code: 'IN.TBILL.91D', tenor: 0.25, label: '3M' },
  { code: 'IN.TBILL.364D', tenor: 1, label: '1Y' },
  { code: 'IN.GSEC.2Y', tenor: 2, label: '2Y' },
  { code: 'IN.GSEC.5Y', tenor: 5, label: '5Y' },
  { code: 'IN.GSEC.10Y', tenor: 10, label: '10Y' },
  { code: 'IN.GSEC.30Y', tenor: 30, label: '30Y' },
];

/** Value on the latest date, and on the nearest date a month earlier. */
function currentAndPrior(series: SeriesResponse | undefined): { now: number | null; prior: number | null } {
  if (!series || series.points.length === 0) return { now: null, prior: null };

  const latest = series.points[series.points.length - 1];
  const target = new Date(new Date(latest.date).getTime() - 30 * 86_400_000).toISOString().slice(0, 10);

  // Walk back to the last observation at or before the target date.
  let prior: number | null = null;
  for (let i = series.points.length - 1; i >= 0; i -= 1) {
    if (series.points[i].date <= target) {
      prior = series.points[i].value;
      break;
    }
  }
  return { now: latest.value, prior };
}

export function YieldCurvePanel() {
  const codes = CURVE_TENORS.map((t) => t.code);
  const query = useMultiSeries(codes, { range: '1Y' });

  const byCode = React.useMemo(
    () => new Map((query.data ?? []).map((s) => [s.meta.code, s])),
    [query.data],
  );

  const points: CurvePoint[] = React.useMemo(
    () =>
      CURVE_TENORS.map((tenor) => {
        const { now, prior } = currentAndPrior(byCode.get(tenor.code));
        return {
          tenor: tenor.tenor,
          label: tenor.label,
          yield: now ?? NaN,
          previous: prior ?? undefined,
        };
      }).filter((p) => Number.isFinite(p.yield)),
    [byCode],
  );

  const slope =
    points.length >= 2
      ? (points[points.length - 1].yield - points[0].yield) * 100
      : null;

  return (
    <Panel>
      <PanelHeader
        title="Sovereign yield curve"
        subtitle="Current against one month ago"
        actions={
          slope !== null ? (
            <span className="tnum text-2xs text-muted-foreground">
              3M–30Y slope {slope > 0 ? '+' : ''}
              {slope.toFixed(0)}bp
            </span>
          ) : null
        }
      />
      <div className="p-1">
        <YieldCurveChart points={points} />
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Inflation contribution
// ---------------------------------------------------------------------------

/**
 * CPI basket weights (2012 series, combined rural + urban).
 *
 * Contribution to headline = component YoY × weight. Food dominates at 45.9%,
 * which is why an identical percentage move in food and in housing has very
 * different consequences for the headline print.
 */
const CPI_WEIGHTS: { code: string; label: string; weight: number }[] = [
  { code: 'IN.CPI.FOOD.YOY', label: 'Food & beverages', weight: 0.459 },
  { code: 'IN.CPI.HOUSING.YOY', label: 'Housing', weight: 0.102 },
  { code: 'IN.CPI.FUEL.YOY', label: 'Fuel & light', weight: 0.0684 },
  { code: 'IN.CPI.TRANSPORT.YOY', label: 'Transport & comms', weight: 0.0853 },
  { code: 'IN.CPI.HEALTH.YOY', label: 'Health', weight: 0.0589 },
  { code: 'IN.CPI.EDUCATION.YOY', label: 'Education', weight: 0.0446 },
];

export function InflationContributionPanel() {
  const codes = [...CPI_WEIGHTS.map((c) => c.code), 'IN.CPI.HEADLINE.YOY'];
  const query = useMultiSeries(codes, { range: '1Y' });

  const contributions: Contribution[] = React.useMemo(() => {
    const byCode = new Map((query.data ?? []).map((s) => [s.meta.code, s]));

    const components = CPI_WEIGHTS.map((component) => {
      const series = byCode.get(component.code);
      const latest = series?.stats.latest;
      return {
        label: `${component.label} (${(component.weight * 100).toFixed(1)}%)`,
        value: latest === null || latest === undefined ? 0 : latest * component.weight,
      };
    }).filter((c) => c.value !== 0);

    const headline = byCode.get('IN.CPI.HEADLINE.YOY')?.stats.latest;
    if (headline !== null && headline !== undefined) {
      components.push({ label: 'Headline CPI', value: headline, isTotal: true } as Contribution);
    }
    return components;
  }, [query.data]);

  const asOf = (query.data ?? []).find((s) => s.meta.code === 'IN.CPI.HEADLINE.YOY')?.stats.latestDate;

  return (
    <Panel>
      <PanelHeader
        title="Contribution to headline inflation"
        subtitle={
          asOf
            ? `Component YoY × basket weight, ${new Date(asOf).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`
            : 'Component YoY × basket weight'
        }
      />
      <div className="p-1">
        <ContributionChart data={contributions} unitSuffix="pp" />
      </div>
      <p className="border-t border-border px-3 py-2 text-2xs leading-relaxed text-muted-foreground">
        Weights are from the 2012-base CPI basket. The listed components cover roughly 82% of the
        basket, so the parts will not sum exactly to the headline — the remainder sits in clothing,
        footwear, pan, tobacco and miscellaneous personal care.
      </p>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Sector heatmap
// ---------------------------------------------------------------------------

const SECTOR_CODES = [
  'IN.NIFTY50', 'IN.BANKNIFTY', 'IN.NIFTY.IT', 'IN.NIFTY.AUTO',
  'IN.NIFTY.PHARMA', 'IN.NIFTY.FMCG', 'IN.NIFTY.METAL', 'IN.NIFTY.REALTY',
  'IN.NIFTY.ENERGY', 'IN.NIFTY.PSUBANK', 'IN.NIFTY.MIDCAP', 'IN.NIFTY.SMALLCAP',
];

const HEATMAP_WINDOWS = [
  { key: '1D', label: 'Session', periods: 1 },
  { key: '1W', label: 'One week', periods: 5 },
  { key: '1M', label: 'One month', periods: 21 },
  { key: '1Y', label: 'One year', periods: 252 },
] as const;

export function SectorHeatmapPanel() {
  const [window, setWindow] = React.useState<(typeof HEATMAP_WINDOWS)[number]>(HEATMAP_WINDOWS[0]);
  const query = useMultiSeries(SECTOR_CODES, { range: '2Y' });

  const cells = React.useMemo(() => {
    return (query.data ?? []).map((series) => {
      const points = series.points;
      const latest = points[points.length - 1];
      const prior = points[points.length - 1 - window.periods];

      const change =
        latest && prior && prior.value !== 0
          ? ((latest.value - prior.value) / Math.abs(prior.value)) * 100
          : null;

      return {
        label: series.meta.shortName,
        value: change,
        detail: latest ? formatValue(latest.value, series.meta.unit, 0) : undefined,
      };
    });
  }, [query.data, window]);

  return (
    <Panel>
      <PanelHeader
        title="Sector performance"
        subtitle="Percentage change over the selected window"
        actions={
          <div className="flex items-center border border-border">
            {HEATMAP_WINDOWS.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => setWindow(w)}
                className={
                  window.key === w.key
                    ? 'bg-surface-raised px-1.5 py-0.5 text-2xs font-medium uppercase tracking-label text-foreground'
                    : 'px-1.5 py-0.5 text-2xs font-medium uppercase tracking-label text-muted-foreground hover:text-foreground'
                }
              >
                {w.key}
              </button>
            ))}
          </div>
        }
      />
      {cells.length === 0 ? (
        <p className="px-3 py-8 text-center text-2xs text-muted-foreground">
          {query.isLoading ? 'Loading…' : 'Sector data unavailable.'}
        </p>
      ) : (
        <Heatmap cells={cells} columns={4} className="border-t border-border" />
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/** Feature panel rendered at the top of a section, keyed by section slug. */
export const FEATURE_PANELS: Record<string, React.ComponentType> = {
  'fixed-income': YieldCurvePanel,
  inflation: InflationContributionPanel,
  markets: SectorHeatmapPanel,
};
