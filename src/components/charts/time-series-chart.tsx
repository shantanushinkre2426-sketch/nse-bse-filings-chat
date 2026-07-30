'use client';

import * as React from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import type { SeriesPoint } from '@/lib/analytics';
import { formatCompact, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

import { axisProps, useChartTheme, withAlpha } from './theme';

/**
 * The terminal's workhorse chart.
 *
 * Institutional conventions baked in: horizontal-only gridlines, no chart
 * junk, a right-hand axis (that is where a trader's eye goes for the current
 * level), tabular figures in the tooltip, and an explicit visual break between
 * observed history and projection.
 */

export interface ChartSeries {
  key: string;
  label: string;
  points: SeriesPoint[];
  colour?: string;
  type?: 'line' | 'area' | 'bar';
  /** Plot against a secondary right axis (for mixed units). */
  axis?: 'left' | 'right';
  strokeWidth?: number;
  dashed?: boolean;
}

export interface ForecastBand {
  points: (SeriesPoint & { lower: number; upper: number })[];
  label?: string;
}

export interface TimeSeriesChartProps {
  series: ChartSeries[];
  height?: number;
  className?: string;
  /** Horizontal rules — inflation target bands, the zero line, a policy rate. */
  referenceLines?: { value: number; label?: string; colour?: string; dashed?: boolean }[];
  /** Shaded horizontal band, e.g. the RBI's 2–6% tolerance corridor. */
  referenceBand?: { from: number; to: number; label?: string };
  forecast?: ForecastBand;
  valueFormatter?: (value: number) => string;
  dateFormatter?: (date: string) => string;
  showLegend?: boolean;
  showGrid?: boolean;
  /** Force the y-domain rather than letting Recharts pick. */
  domain?: [number | 'auto' | 'dataMin' | 'dataMax', number | 'auto' | 'dataMin' | 'dataMax'];
  /** Start the y-axis at zero — right for volumes, wrong for yields. */
  zeroBaseline?: boolean;
  emptyMessage?: string;
}

interface Row {
  date: string;
  [key: string]: string | number | null | undefined;
}

/** Pivot per-series points onto a shared date axis. */
function toRows(series: ChartSeries[], forecast?: ForecastBand): Row[] {
  const dates = new Set<string>();
  for (const s of series) for (const p of s.points) dates.add(p.date);
  if (forecast) for (const p of forecast.points) dates.add(p.date);

  const index = new Map<string, Map<string, number>>();
  for (const s of series) index.set(s.key, new Map(s.points.map((p) => [p.date, p.value])));

  const forecastIndex = forecast
    ? new Map(forecast.points.map((p) => [p.date, p]))
    : null;

  return Array.from(dates)
    .sort()
    .map((date) => {
      const row: Row = { date };
      for (const s of series) row[s.key] = index.get(s.key)?.get(date) ?? null;

      if (forecastIndex) {
        const f = forecastIndex.get(date);
        row.__forecast = f?.value ?? null;
        // Recharts stacks an area from `lower` by `range`, which draws the band.
        row.__lower = f?.lower ?? null;
        row.__range = f ? f.upper - f.lower : null;
      }
      return row;
    });
}

function defaultDateLabel(date: string): string {
  const d = new Date(date);
  return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

function TerminalTooltip({
  active,
  payload,
  label,
  valueFormatter,
  dateFormatter,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string; dataKey?: string }[];
  label?: string;
  valueFormatter: (v: number) => string;
  dateFormatter: (d: string) => string;
}) {
  if (!active || !payload?.length) return null;

  const rows = payload.filter(
    (p) => p.value !== null && p.value !== undefined && !String(p.dataKey).startsWith('__'),
  );
  if (rows.length === 0) return null;

  return (
    <div className="border border-border-strong bg-popover/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-sm">
      <div className="mb-1 text-2xs uppercase tracking-label text-muted-foreground">
        {label ? dateFormatter(label) : ''}
      </div>
      <div className="space-y-0.5">
        {rows.map((row) => (
          <div key={row.dataKey} className="flex items-center gap-2 text-xs">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: row.color }}
            />
            <span className="text-muted-foreground">{row.name}</span>
            <span className="tnum ml-auto font-medium text-foreground">
              {typeof row.value === 'number' ? valueFormatter(row.value) : row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TimeSeriesChart({
  series,
  height = 260,
  className,
  referenceLines = [],
  referenceBand,
  forecast,
  valueFormatter,
  dateFormatter = defaultDateLabel,
  showLegend = false,
  showGrid = true,
  domain,
  zeroBaseline = false,
  emptyMessage = 'No observations in this window.',
}: TimeSeriesChartProps) {
  const theme = useChartTheme();
  const rows = React.useMemo(() => toRows(series, forecast), [series, forecast]);

  const format = React.useCallback(
    (value: number) => (valueFormatter ? valueFormatter(value) : formatNumber(value, 2)),
    [valueFormatter],
  );

  const hasData = rows.some((row) => series.some((s) => row[s.key] !== null));
  if (!hasData) {
    return (
      <div
        className={cn('flex items-center justify-center text-2xs text-muted-foreground', className)}
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const yDomain =
    domain ?? (zeroBaseline ? ([0, 'auto'] as const) : (['auto', 'auto'] as const));

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            {series.map((s, i) => {
              const colour = s.colour ?? theme.series[i % theme.series.length];
              return (
                <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colour} stopOpacity={0.24} />
                  <stop offset="100%" stopColor={colour} stopOpacity={0.01} />
                </linearGradient>
              );
            })}
          </defs>

          {showGrid ? (
            <CartesianGrid stroke={theme.grid} strokeDasharray="0" vertical={false} />
          ) : null}

          <XAxis
            xAxisId={0}
            dataKey="date"
            {...axisProps(theme)}
            tickFormatter={dateFormatter}
            minTickGap={44}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId={0}
            {...axisProps(theme)}
            orientation="right"
            width={52}
            domain={yDomain as [number | string, number | string]}
            tickFormatter={(v: number) => (Math.abs(v) >= 10_000 ? formatCompact(v, 1) : formatNumber(v, Math.abs(v) < 10 ? 1 : 0))}
          />

          {referenceBand ? (
            <ReferenceArea
              xAxisId={0}
              yAxisId={0}
              y1={referenceBand.from}
              y2={referenceBand.to}
              fill={theme.primary}
              fillOpacity={0.05}
              stroke="none"
              label={
                referenceBand.label
                  ? { value: referenceBand.label, position: 'insideTopLeft', fill: theme['muted-foreground'], fontSize: 9 }
                  : undefined
              }
            />
          ) : null}

          {referenceLines.map((line) => (
            <ReferenceLine
              key={`${line.value}-${line.label ?? ''}`}
              xAxisId={0}
              yAxisId={0}
              y={line.value}
              stroke={line.colour ?? theme['muted-foreground']}
              strokeDasharray={line.dashed === false ? undefined : '3 3'}
              strokeWidth={1}
              label={
                line.label
                  ? { value: line.label, position: 'insideTopRight', fill: theme['muted-foreground'], fontSize: 9 }
                  : undefined
              }
            />
          ))}

          <Tooltip
            content={
              <TerminalTooltip valueFormatter={format} dateFormatter={dateFormatter} />
            }
            cursor={{ stroke: theme['muted-foreground'], strokeWidth: 1, strokeDasharray: '3 3' }}
          />

          {showLegend ? (
            <Legend
              verticalAlign="top"
              align="left"
              height={22}
              iconType="plainline"
              iconSize={10}
              wrapperStyle={{ fontSize: 10, color: theme['muted-foreground'], paddingBottom: 4 }}
            />
          ) : null}

          {/* Confidence band, drawn first so the lines sit on top. */}
          {forecast ? (
            <>
              <Area
                xAxisId={0}
                yAxisId={0}
                dataKey="__lower"
                stackId="forecast-band"
                stroke="none"
                fill="transparent"
                isAnimationActive={false}
                legendType="none"
              />
              <Area
                xAxisId={0}
                yAxisId={0}
                dataKey="__range"
                stackId="forecast-band"
                stroke="none"
                fill={withAlpha(theme.primary, 0.12)}
                isAnimationActive={false}
                legendType="none"
                name={forecast.label ?? 'Projection band'}
              />
            </>
          ) : null}

          {series.map((s, i) => {
            const colour = s.colour ?? theme.series[i % theme.series.length];
            // Axis ids are stated explicitly rather than relying on Recharts'
            // defaultProps: React 19 ignores defaultProps on function
            // components, so an omitted id resolves to `undefined` and the
            // chart throws when it looks the axis up.
            const common = {
              dataKey: s.key,
              name: s.label,
              xAxisId: 0,
              yAxisId: 0,
              isAnimationActive: false,
              connectNulls: true,
            } as const;

            if (s.type === 'bar') {
              return <Bar key={s.key} {...common} fill={colour} radius={[1, 1, 0, 0]} maxBarSize={18} />;
            }
            if (s.type === 'area') {
              return (
                <Area
                  key={s.key}
                  {...common}
                  stroke={colour}
                  strokeWidth={s.strokeWidth ?? 1.5}
                  fill={`url(#grad-${s.key})`}
                  dot={false}
                  activeDot={{ r: 2.5, strokeWidth: 0 }}
                />
              );
            }
            return (
              <Line
                key={s.key}
                {...common}
                stroke={colour}
                strokeWidth={s.strokeWidth ?? 1.5}
                strokeDasharray={s.dashed ? '4 3' : undefined}
                dot={false}
                activeDot={{ r: 2.5, strokeWidth: 0 }}
              />
            );
          })}

          {forecast ? (
            <Line
              xAxisId={0}
              yAxisId={0}
              dataKey="__forecast"
              name={forecast.label ?? 'Projection'}
              stroke={theme.primary}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
