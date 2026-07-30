'use client';

import { motion } from 'framer-motion';
import { ArrowUpRight, Pin } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { PercentileBar, Sparkline } from '@/components/charts/sparkline';
import { Badge, Delta, StatusDot, TrendGlyph } from '@/components/ui/primitives';
import { Hint } from '@/components/ui/overlays';
import { formatValue, isRateUnit, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { IndicatorCard as CardPayload } from '@/types/api';

/**
 * The executive card.
 *
 * Every element earns its place: the level, the change and its direction, the
 * period the print refers to, where it sits in its own history, a 52-week
 * shape, the source, and how stale it is. That is the full set of questions an
 * analyst asks of a number before deciding whether to care about it.
 */

export interface MetricCardProps {
  card: CardPayload;
  /** `hero` is the large executive tile; `compact` is the dense grid row. */
  variant?: 'hero' | 'compact' | 'row';
  className?: string;
  onPin?: (code: string) => void;
  pinned?: boolean;
  /** Suppress the entry animation in long lists. */
  animate?: boolean;
  index?: number;
}

function invertPolarity(polarity: CardPayload['meta']['polarity']): boolean {
  return polarity === 'LOWER_IS_BETTER';
}

/**
 * Sparkline colour.
 *
 * The line encodes whether the *economics* improved over the window, not
 * whether the number went up: a falling inflation series is green and a falling
 * GDP series is red. Neutral-polarity series keep the plain up/down convention,
 * which is what a market screen shows for an index level.
 */
function sparklineColour(card: CardPayload): string | undefined {
  const points = card.sparkline.filter((p) => Number.isFinite(p.value));
  if (points.length < 2) return undefined;

  const rising = points[points.length - 1].value >= points[0].value;

  if (card.meta.polarity === 'NEUTRAL') {
    return rising ? 'hsl(var(--pos))' : 'hsl(var(--neg))';
  }
  const favourable = card.meta.polarity === 'LOWER_IS_BETTER' ? !rising : rising;
  return favourable ? 'hsl(var(--pos))' : 'hsl(var(--neg))';
}

/** 52-week position, expressed the way a trading screen shows it. */
function rangePosition(card: CardPayload): number | null {
  const { latest, high52, low52 } = card.stats;
  if (latest === null || high52 === null || low52 === null || high52 === low52) return null;
  return ((latest - low52) / (high52 - low52)) * 100;
}

export function MetricCard({
  card,
  variant = 'hero',
  className,
  onPin,
  pinned = false,
  animate = true,
  index = 0,
}: MetricCardProps) {
  const { meta, stats, display } = card;
  const invert = invertPolarity(meta.polarity);
  const position = rangePosition(card);

  const body = (
    <div
      className={cn(
        'group relative flex h-full flex-col border border-border bg-surface transition-colors',
        'hover:border-border-strong hover:bg-surface-raised',
        variant === 'hero' ? 'p-3' : 'p-2.5',
        className,
      )}
    >
      {/* Header: name, status, provenance */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Hint label={card.statusReason}>
              <span className="flex items-center">
                <StatusDot status={card.status} />
              </span>
            </Hint>
            <span
              className={cn(
                'truncate font-medium text-foreground/90',
                variant === 'hero' ? 'text-xs' : 'text-2xs',
              )}
            >
              {meta.shortName}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          {onPin ? (
            <Hint label={pinned ? 'Unpin from the rail' : 'Pin to the rail'}>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onPin(meta.code);
                }}
                className={cn(
                  'rounded-sm p-0.5 text-muted-foreground hover:text-foreground',
                  pinned && 'text-primary opacity-100',
                )}
                aria-label={pinned ? 'Unpin' : 'Pin'}
              >
                <Pin className={cn('h-3 w-3', pinned && 'fill-current')} />
              </button>
            </Hint>
          ) : null}
          <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
        </div>
      </div>

      {/* Value block */}
      <div className={cn('flex items-baseline gap-2', variant === 'hero' ? 'mt-2' : 'mt-1.5')}>
        <span
          className={cn(
            'tnum font-semibold tracking-tight text-foreground',
            variant === 'hero' ? 'text-2xl' : 'text-base',
          )}
        >
          {display.value}
        </span>
        <Delta value={stats.change} invert={invert} className="flex items-center gap-1 text-2xs font-medium">
          <TrendGlyph direction={stats.direction} />
          {display.change}
          {/*
            The percentage change of a rate is arithmetically valid and
            analytically useless — a move from 0.25% to 3.60% inflation is not
            a "1,340% increase". Rate series show the level change only.
          */}
          {!isRateUnit(meta.unit) &&
          stats.changePercent !== null &&
          Math.abs(stats.changePercent) < 1_000 ? (
            <span className="text-muted-foreground">({display.changePercent})</span>
          ) : null}
        </Delta>
      </div>

      {/* Period + previous */}
      <div className="mt-1 flex items-center gap-2 text-2xs text-muted-foreground">
        <span>{display.period}</span>
        <span className="text-border-strong">|</span>
        <span className="tnum">prev {display.previous}</span>
      </div>

      {/* Sparkline */}
      <div className={cn('flex-1', variant === 'hero' ? 'mt-3' : 'mt-2')}>
        <Sparkline
          points={card.sparkline}
          width={variant === 'hero' ? 240 : 180}
          height={variant === 'hero' ? 40 : 26}
          className="w-full"
          colour={sparklineColour(card)}
        />
      </div>

      {/* Percentile + 52w range */}
      {variant === 'hero' ? (
        <div className="mt-2.5 space-y-1">
          <Hint
            label={
              stats.percentile === null
                ? 'Percentile unavailable.'
                : `${stats.percentile.toFixed(0)}th percentile of its own recorded history (${stats.observations} observations).`
            }
          >
            <div>
              <PercentileBar percentile={stats.percentile} invert={invert} />
            </div>
          </Hint>
          <div className="flex items-center justify-between text-2xs text-muted-foreground">
            <span className="tnum">
              {stats.low52 !== null ? formatValue(stats.low52, meta.unit, meta.decimals) : '—'}
            </span>
            <span className="uppercase tracking-label opacity-70">
              {position === null ? '52w range' : `${position.toFixed(0)}% of 52w range`}
            </span>
            <span className="tnum">
              {stats.high52 !== null ? formatValue(stats.high52, meta.unit, meta.decimals) : '—'}
            </span>
          </div>
        </div>
      ) : null}

      {/* Footer: provenance */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-1.5 text-2xs text-muted-foreground">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{meta.source.shortName}</span>
          {meta.isReferenceData ? (
            <Hint label="Bundled reference data — this series has not yet been refreshed from a live source. Not an official print.">
              <span>
                <Badge variant="warn" className="px-1 py-0 text-[9px]">
                  REF
                </Badge>
              </span>
            </Hint>
          ) : null}
        </div>
        <Hint
          label={
            meta.nextReleaseAt
              ? `Next expected: ${new Date(meta.nextReleaseAt).toDateString()}. Frequency: ${meta.frequencyLabel}.`
              : `Frequency: ${meta.frequencyLabel}.`
          }
        >
          <span className="shrink-0 tabular-nums">{relativeTime(meta.lastObservedAt)}</span>
        </Hint>
      </div>
    </div>
  );

  const wrapped = animate ? (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: Math.min(index * 0.012, 0.2), ease: 'easeOut' }}
      className="h-full"
    >
      {body}
    </motion.div>
  ) : (
    body
  );

  return (
    <Link href={`/terminal/indicator/${encodeURIComponent(meta.code)}`} className="block h-full">
      {wrapped}
    </Link>
  );
}

/**
 * Dense table row variant, used where a card grid would waste vertical space
 * (sector lists, watchlists, the pinned rail).
 */
export function MetricRow({ card }: { card: CardPayload }) {
  const invert = invertPolarity(card.meta.polarity);

  return (
    <Link
      href={`/terminal/indicator/${encodeURIComponent(card.meta.code)}`}
      className="flex items-center gap-2 border-b border-border px-3 py-1.5 transition-colors last:border-b-0 hover:bg-surface-raised sm:gap-3"
    >
      <StatusDot status={card.status} />
      <span className="min-w-0 flex-1 truncate text-xs text-foreground/90">{card.meta.shortName}</span>
      {/* The sparkline is the first thing to go on a narrow screen — the name
          and the number have to stay legible. */}
      <Sparkline
        points={card.sparkline}
        width={72}
        height={18}
        filled={false}
        showLast={false}
        colour={sparklineColour(card)}
        className="hidden sm:block"
      />
      <span className="tnum shrink-0 text-right text-xs font-medium sm:w-24">
        {card.display.value}
      </span>
      <Delta value={card.stats.change} invert={invert} className="w-16 shrink-0 text-right text-2xs sm:w-20">
        {card.display.changePercent}
      </Delta>
    </Link>
  );
}
