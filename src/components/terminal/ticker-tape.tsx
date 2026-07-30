'use client';

import Link from 'next/link';
import * as React from 'react';

import { useDashboard } from '@/hooks/use-terminal';
import { cn } from '@/lib/utils';
import type { IndicatorCard } from '@/types/api';

/**
 * Ticker tape.
 *
 * The strip along the top of every trading floor. Scrolls continuously via a
 * CSS transform on a duplicated track — no JavaScript per frame — and pauses on
 * hover so a number can actually be read.
 */

function TickerItem({ card }: { card: IndicatorCard }) {
  const change = card.stats.changePercent;
  const tone =
    change === null || change === 0
      ? 'text-flat'
      : change > 0
        ? 'text-pos'
        : 'text-neg';

  return (
    <Link
      href={`/terminal/indicator/${encodeURIComponent(card.meta.code)}`}
      className="flex shrink-0 items-baseline gap-1.5 px-3 transition-opacity hover:opacity-70"
    >
      <span className="text-2xs font-medium uppercase tracking-label text-muted-foreground">
        {card.meta.shortName}
      </span>
      <span className="tnum text-xs font-medium text-foreground">{card.display.value}</span>
      <span className={cn('tnum text-2xs', tone)}>
        {change === null ? '—' : `${change > 0 ? '▲' : change < 0 ? '▼' : '—'} ${Math.abs(change).toFixed(2)}%`}
      </span>
    </Link>
  );
}

export function TickerTape({ className }: { className?: string }) {
  const { data, isLoading } = useDashboard();
  const cards = data?.marketSnapshot ?? [];

  if (isLoading || cards.length === 0) {
    return (
      <div
        className={cn(
          'h-7 border-b border-border bg-surface-sunken',
          className,
        )}
        aria-hidden
      />
    );
  }

  // The track is rendered twice so the translate loop is seamless.
  const track = [...cards, ...cards];

  return (
    <div
      className={cn(
        'group relative h-7 overflow-hidden border-b border-border bg-surface-sunken',
        className,
      )}
      role="marquee"
      aria-label="Market snapshot"
    >
      <div
        className="flex h-full w-max items-center group-hover:[animation-play-state:paused] motion-reduce:animate-none"
        style={{
          animation: `ticker-scroll ${Math.max(cards.length * 6, 40)}s linear infinite`,
        }}
      >
        {track.map((card, i) => (
          <React.Fragment key={`${card.meta.code}-${i}`}>
            <TickerItem card={card} />
            <span className="h-2.5 w-px shrink-0 bg-border" />
          </React.Fragment>
        ))}
      </div>

      {/* Edge fades so items enter and leave rather than snapping. */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface-sunken to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface-sunken to-transparent" />

      <style jsx global>{`
        @keyframes ticker-scroll {
          from {
            transform: translateX(0);
          }
          to {
            transform: translateX(-50%);
          }
        }
      `}</style>
    </div>
  );
}
