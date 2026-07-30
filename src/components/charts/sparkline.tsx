'use client';

import * as React from 'react';

import type { SeriesPoint } from '@/lib/analytics';
import { cn } from '@/lib/utils';

/**
 * Sparkline.
 *
 * Hand-drawn SVG rather than Recharts: a card grid renders twenty of these and
 * the chart library's ResponsiveContainer costs a resize observer apiece. This
 * version is a single path with no layout effects.
 */

export interface SparklineProps {
  points: SeriesPoint[];
  className?: string;
  width?: number;
  height?: number;
  colour?: string;
  /** Fill the area under the line. */
  filled?: boolean;
  /** Draw a dotted line at zero when the series crosses it. */
  showZero?: boolean;
  /** Mark the final observation. */
  showLast?: boolean;
  strokeWidth?: number;
}

export function Sparkline({
  points,
  className,
  width = 120,
  height = 32,
  colour,
  filled = true,
  showZero = true,
  showLast = true,
  strokeWidth = 1.25,
}: SparklineProps) {
  const geometry = React.useMemo(() => {
    const values = points.map((p) => p.value).filter(Number.isFinite);
    if (values.length < 2) return null;

    const min = Math.min(...values);
    const max = Math.max(...values);
    // Pad a flat series so it renders as a centred line rather than clipping.
    const span = max - min || Math.abs(max) || 1;
    const pad = span * 0.08;
    const lo = min - pad;
    const hi = max + pad;

    const x = (i: number) => (i / (values.length - 1)) * width;
    const y = (v: number) => height - ((v - lo) / (hi - lo)) * height;

    const line = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
    const area = `${line} L${width},${height} L0,${height} Z`;

    const crossesZero = lo < 0 && hi > 0;

    return {
      line,
      area,
      zeroY: crossesZero ? y(0) : null,
      lastX: x(values.length - 1),
      lastY: y(values[values.length - 1]),
      rising: values[values.length - 1] >= values[0],
    };
  }, [points, width, height]);

  // Hooks must run unconditionally, so the id is generated before the early
  // return for an empty series.
  const gradientId = React.useId();

  if (!geometry) {
    return <div className={cn('h-8 w-[120px]', className)} aria-hidden />;
  }

  const stroke = colour ?? (geometry.rising ? 'hsl(var(--pos))' : 'hsl(var(--neg))');

  return (
    <svg
      className={cn('overflow-visible', className)}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Trend"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={0.22} />
          <stop offset="100%" stopColor={stroke} stopOpacity={0} />
        </linearGradient>
      </defs>

      {showZero && geometry.zeroY !== null ? (
        <line
          x1={0}
          x2={width}
          y1={geometry.zeroY}
          y2={geometry.zeroY}
          stroke="hsl(var(--muted-foreground))"
          strokeWidth={0.5}
          strokeDasharray="2 2"
          opacity={0.5}
        />
      ) : null}

      {filled ? <path d={geometry.area} fill={`url(#${gradientId})`} /> : null}

      <path
        d={geometry.line}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {showLast ? <circle cx={geometry.lastX} cy={geometry.lastY} r={1.6} fill={stroke} /> : null}
    </svg>
  );
}

/**
 * Percentile rail.
 *
 * Shows where the current reading sits in its own history — the "is this high?"
 * question every card has to answer without a chart.
 */
export function PercentileBar({
  percentile,
  className,
  invert = false,
}: {
  percentile: number | null;
  className?: string;
  invert?: boolean;
}) {
  if (percentile === null || !Number.isFinite(percentile)) {
    return <div className={cn('h-1 w-full bg-muted/40', className)} />;
  }

  const clamped = Math.min(Math.max(percentile, 0), 100);
  // High percentile is not inherently good: invert for series where low is best.
  const extreme = invert ? clamped : 100 - clamped;
  const tone =
    extreme > 85 ? 'bg-status-red' : extreme > 65 ? 'bg-status-amber' : 'bg-muted-foreground/60';

  return (
    <div className={cn('relative h-1 w-full overflow-hidden bg-muted/40', className)}>
      <div
        className={cn('absolute top-0 h-full w-[2px]', tone)}
        style={{ left: `calc(${clamped}% - 1px)` }}
      />
      <div className="absolute inset-y-0 left-1/2 w-px bg-border-strong/60" />
    </div>
  );
}
