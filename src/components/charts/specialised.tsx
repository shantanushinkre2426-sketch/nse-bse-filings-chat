'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';

import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

import { axisProps, useChartTheme, withAlpha } from './theme';

/**
 * Purpose-built charts for specific macro questions. Each exists because a
 * generic line chart answers its question badly.
 */

// ---------------------------------------------------------------------------
// Yield curve
// ---------------------------------------------------------------------------

export interface CurvePoint {
  /** Tenor in years — the x-axis is maturity, not time. */
  tenor: number;
  label: string;
  yield: number;
  /** Same tenor a month ago, drawn as a faint comparison line. */
  previous?: number;
}

export function YieldCurveChart({
  points,
  height = 220,
  className,
}: {
  points: CurvePoint[];
  height?: number;
  className?: string;
}) {
  const theme = useChartTheme();
  if (points.length < 2) {
    return (
      <div className={cn('flex items-center justify-center text-2xs text-muted-foreground', className)} style={{ height }}>
        Curve data unavailable.
      </div>
    );
  }

  const hasPrevious = points.some((p) => p.previous !== undefined);

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 10, right: 10, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={theme.grid} vertical={false} />
          <XAxis xAxisId={0} dataKey="label" {...axisProps(theme)} />
          <YAxis
            yAxisId={0}
            {...axisProps(theme)}
            orientation="right"
            width={46}
            domain={['dataMin - 0.15', 'dataMax + 0.15']}
            tickFormatter={(v: number) => `${v.toFixed(2)}%`}
          />
          <Tooltip
            contentStyle={{
              background: theme['surface-raised'],
              border: `1px solid ${theme.border}`,
              fontSize: 11,
            }}
            formatter={(value: number, name: string) => [`${value.toFixed(3)}%`, name === 'yield' ? 'Current' : 'One month ago']}
            labelStyle={{ color: theme['muted-foreground'], fontSize: 10 }}
          />
          {hasPrevious ? (
            <Line
              xAxisId={0}
              yAxisId={0}
              dataKey="previous"
              stroke={theme['muted-foreground']}
              strokeWidth={1}
              strokeDasharray="3 3"
              dot={false}
              isAnimationActive={false}
            />
          ) : null}
          <Line
            xAxisId={0}
            yAxisId={0}
            dataKey="yield"
            stroke={theme.primary}
            strokeWidth={2}
            dot={{ r: 2.5, fill: theme.primary, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Contribution / waterfall
// ---------------------------------------------------------------------------

export interface Contribution {
  label: string;
  value: number;
  /** Render as the total bar rather than a component. */
  isTotal?: boolean;
}

/**
 * Contribution chart.
 *
 * The right way to read Indian CPI: headline is a weighted sum, and the
 * question is always which component is doing the work.
 */
export function ContributionChart({
  data,
  height = 240,
  className,
  unitSuffix = 'pp',
}: {
  data: Contribution[];
  height?: number;
  className?: string;
  unitSuffix?: string;
}) {
  const theme = useChartTheme();

  if (data.length === 0) {
    return (
      <div className={cn('flex items-center justify-center text-2xs text-muted-foreground', className)} style={{ height }}>
        Contribution breakdown unavailable.
      </div>
    );
  }

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 44, bottom: 4, left: 4 }}>
          <CartesianGrid stroke={theme.grid} horizontal={false} />
          <XAxis xAxisId={0} type="number" {...axisProps(theme)} tickFormatter={(v: number) => `${v.toFixed(1)}`} />
          <YAxis
            yAxisId={0}
            type="category"
            dataKey="label"
            {...axisProps(theme)}
            width={132}
            tick={{ fill: theme['muted-foreground'], fontSize: 10 }}
          />
          <ReferenceLine xAxisId={0} yAxisId={0} x={0} stroke={theme.border} strokeWidth={1} />
          <Tooltip
            cursor={{ fill: withAlpha(theme['muted-foreground'], 0.06) }}
            contentStyle={{
              background: theme['surface-raised'],
              border: `1px solid ${theme.border}`,
              fontSize: 11,
            }}
            formatter={(value: number) => [`${formatNumber(value, 2)} ${unitSuffix}`, 'Contribution']}
          />
          <Bar xAxisId={0} yAxisId={0} dataKey="value" radius={[0, 1, 1, 0]} maxBarSize={16} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell
                key={entry.label}
                fill={
                  entry.isTotal
                    ? theme.primary
                    : entry.value >= 0
                      ? theme.neg // rising prices are the adverse direction
                      : theme.pos
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Scatter with regression line
// ---------------------------------------------------------------------------

export function RegressionScatter({
  points,
  regression,
  xLabel,
  yLabel,
  height = 300,
  className,
}: {
  points: { x: number; y: number; date: string }[];
  regression: { slope: number; intercept: number } | null;
  xLabel: string;
  yLabel: string;
  height?: number;
  className?: string;
}) {
  const theme = useChartTheme();

  const fitted = React.useMemo(() => {
    if (!regression || points.length < 2) return [];
    const xs = points.map((p) => p.x);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    return [
      { x: min, y: regression.intercept + regression.slope * min },
      { x: max, y: regression.intercept + regression.slope * max },
    ];
  }, [regression, points]);

  if (points.length < 3) {
    return (
      <div className={cn('flex items-center justify-center text-2xs text-muted-foreground', className)} style={{ height }}>
        Not enough overlapping observations to fit a relationship.
      </div>
    );
  }

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 16, bottom: 28, left: 8 }}>
          <CartesianGrid stroke={theme.grid} />
          <XAxis xAxisId={0} type="number" dataKey="x" {...axisProps(theme)} domain={['dataMin', 'dataMax']}>
            <Label value={xLabel} position="insideBottom" offset={-16} fill={theme['muted-foreground']} fontSize={10} />
          </XAxis>
          <YAxis yAxisId={0} type="number" dataKey="y" {...axisProps(theme)} domain={['dataMin', 'dataMax']} width={52}>
            <Label value={yLabel} angle={-90} position="insideLeft" fill={theme['muted-foreground']} fontSize={10} />
          </YAxis>
          <ZAxis zAxisId={0} range={[16, 16]} />
          <Tooltip
            cursor={{ strokeDasharray: '3 3', stroke: theme['muted-foreground'] }}
            contentStyle={{
              background: theme['surface-raised'],
              border: `1px solid ${theme.border}`,
              fontSize: 11,
            }}
            formatter={(value: number, name: string) => [formatNumber(value, 2), name === 'x' ? xLabel : yLabel]}
            labelFormatter={() => ''}
          />
          <Scatter xAxisId={0} yAxisId={0} zAxisId={0} data={points} fill={withAlpha(theme['series-2'], 0.6)} isAnimationActive={false} />
          {fitted.length === 2 ? (
            <Scatter
              xAxisId={0}
              yAxisId={0}
              zAxisId={0}
              data={fitted}
              line={{ stroke: theme.primary, strokeWidth: 1.5 }}
              shape={() => <g />}
              isAnimationActive={false}
              legendType="none"
            />
          ) : null}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------

export interface HeatmapCell {
  label: string;
  value: number | null;
  /** Secondary line inside the tile, e.g. the level beneath the change. */
  detail?: string;
  href?: string;
}

/**
 * Performance heatmap.
 *
 * Colour encodes the magnitude of a signed change, scaled to the largest
 * absolute move on the board so a quiet day does not render as a wall of red.
 */
export function Heatmap({
  cells,
  className,
  columns = 4,
  onSelect,
}: {
  cells: HeatmapCell[];
  className?: string;
  columns?: number;
  onSelect?: (cell: HeatmapCell) => void;
}) {
  const maxAbs = React.useMemo(() => {
    const values = cells.map((c) => Math.abs(c.value ?? 0)).filter(Number.isFinite);
    return Math.max(...values, 0.5);
  }, [cells]);

  return (
    <div
      className={cn('grid gap-px bg-border', className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {cells.map((cell) => {
        const value = cell.value;
        const intensity = value === null ? 0 : Math.min(Math.abs(value) / maxAbs, 1);
        const positive = (value ?? 0) >= 0;
        const background =
          value === null
            ? 'hsl(var(--surface))'
            : `hsl(var(--${positive ? 'pos' : 'neg'}) / ${(0.08 + intensity * 0.32).toFixed(3)})`;

        return (
          <button
            key={cell.label}
            type="button"
            onClick={() => onSelect?.(cell)}
            style={{ background }}
            className={cn(
              'flex flex-col items-start justify-between p-2 text-left transition-opacity',
              onSelect ? 'cursor-pointer hover:opacity-80' : 'cursor-default',
            )}
          >
            <span className="w-full truncate text-2xs font-medium text-foreground/90">{cell.label}</span>
            <span
              className={cn(
                'tnum mt-1 text-sm font-semibold',
                value === null ? 'text-muted-foreground' : positive ? 'text-pos' : 'text-neg',
              )}
            >
              {value === null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(2)}%`}
            </span>
            {cell.detail ? (
              <span className="tnum text-2xs text-muted-foreground">{cell.detail}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Seasonality
// ---------------------------------------------------------------------------

export function SeasonalityChart({
  factors,
  height = 200,
  className,
  /** `%` for a multiplicative decomposition, empty for an additive one. */
  unitSuffix = '%',
}: {
  factors: { label: string; factor: number; observations: number }[];
  height?: number;
  className?: string;
  unitSuffix?: string;
}) {
  const theme = useChartTheme();

  if (factors.length === 0) {
    return (
      <div className={cn('flex items-center justify-center text-2xs text-muted-foreground', className)} style={{ height }}>
        At least two full years of history are needed to estimate seasonality.
      </div>
    );
  }

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={factors} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid stroke={theme.grid} vertical={false} />
          <XAxis xAxisId={0} dataKey="label" {...axisProps(theme)} />
          <YAxis
            yAxisId={0}
            {...axisProps(theme)}
            orientation="right"
            width={44}
            tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v.toFixed(unitSuffix ? 0 : 2)}${unitSuffix}`}
          />
          <ReferenceLine xAxisId={0} yAxisId={0} y={0} stroke={theme.border} />
          <Tooltip
            cursor={{ fill: withAlpha(theme['muted-foreground'], 0.06) }}
            contentStyle={{
              background: theme['surface-raised'],
              border: `1px solid ${theme.border}`,
              fontSize: 11,
            }}
            formatter={(value: number, _name, item) => [
              `${value > 0 ? '+' : ''}${value.toFixed(2)}${unitSuffix} (${(item?.payload as { observations?: number })?.observations ?? 0} obs)`,
              'Deviation from trend',
            ]}
          />
          <Bar xAxisId={0} yAxisId={0} dataKey="factor" radius={[1, 1, 0, 0]} maxBarSize={26} isAnimationActive={false}>
            {factors.map((f) => (
              <Cell key={f.label} fill={f.factor >= 0 ? theme['series-2'] : theme['series-5']} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lead–lag profile
// ---------------------------------------------------------------------------

export function LeadLagChart({
  data,
  height = 180,
  className,
}: {
  data: { lag: number; correlation: number }[];
  height?: number;
  className?: string;
}) {
  const theme = useChartTheme();

  if (data.length === 0) {
    return (
      <div className={cn('flex items-center justify-center text-2xs text-muted-foreground', className)} style={{ height }}>
        Lead–lag profile unavailable.
      </div>
    );
  }

  const best = data.reduce((a, b) => (Math.abs(b.correlation) > Math.abs(a.correlation) ? b : a));

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 16, left: 0 }}>
          <CartesianGrid stroke={theme.grid} vertical={false} />
          <XAxis xAxisId={0} dataKey="lag" {...axisProps(theme)}>
            <Label value="Lag (periods) — positive means the first series leads" position="insideBottom" offset={-12} fill={theme['muted-foreground']} fontSize={9} />
          </XAxis>
          <YAxis yAxisId={0} {...axisProps(theme)} orientation="right" width={40} domain={[-1, 1]} tickFormatter={(v: number) => v.toFixed(1)} />
          <ReferenceLine xAxisId={0} yAxisId={0} y={0} stroke={theme.border} />
          <Tooltip
            cursor={{ fill: withAlpha(theme['muted-foreground'], 0.06) }}
            contentStyle={{
              background: theme['surface-raised'],
              border: `1px solid ${theme.border}`,
              fontSize: 11,
            }}
            formatter={(value: number) => [value.toFixed(3), 'Correlation']}
            labelFormatter={(lag: number) => `Lag ${lag}`}
          />
          <Bar xAxisId={0} yAxisId={0} dataKey="correlation" maxBarSize={14} isAnimationActive={false}>
            {data.map((d) => (
              <Cell
                key={d.lag}
                fill={d.lag === best.lag ? theme.primary : withAlpha(theme['series-2'], 0.5)}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
