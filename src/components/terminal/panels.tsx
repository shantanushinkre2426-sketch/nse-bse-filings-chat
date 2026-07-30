'use client';

import { AlertTriangle, ArrowUpRight, Clock3, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { Badge, Panel, PanelHeader, StatusDot } from '@/components/ui/primitives';
import { Hint } from '@/components/ui/overlays';
import { useNow } from '@/hooks/use-terminal';
import { countdown, formatDate, formatNumber, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CalendarEvent, DashboardPayload, NewsItemPayload, TrafficLight } from '@/types/api';

/** Reusable panels composed by the section pages. */

// ---------------------------------------------------------------------------
// Regime strip
// ---------------------------------------------------------------------------

const PILLARS: { key: keyof Omit<DashboardPayload['regime'], 'summary'>; label: string; hint: string }[] = [
  { key: 'growth', label: 'Growth', hint: 'GDP, IIP and the PMIs.' },
  { key: 'inflation', label: 'Inflation', hint: 'Headline and core CPI against the tolerance band.' },
  { key: 'external', label: 'External', hint: 'Current account, reserves and the rupee.' },
  { key: 'financial', label: 'Financial', hint: 'Credit growth, volatility and the 10-year yield.' },
  { key: 'fiscal', label: 'Fiscal', hint: 'Central government deficit against the consolidation path.' },
];

const STATUS_LABEL: Record<TrafficLight, string> = {
  green: 'In band',
  amber: 'Watch',
  red: 'Stressed',
  grey: 'No read',
};

export function RegimeStrip({ regime }: { regime: DashboardPayload['regime'] }) {
  return (
    <Panel className="overflow-hidden">
      <div className="grid grid-cols-2 divide-x divide-border sm:grid-cols-3 lg:grid-cols-5">
        {PILLARS.map((pillar) => {
          const status = regime[pillar.key];
          return (
            <Hint key={pillar.key} label={pillar.hint}>
              <div className="flex items-center gap-2 px-3 py-2.5">
                <StatusDot status={status} pulse={status === 'red'} />
                <div className="min-w-0">
                  <div className="label-eyebrow">{pillar.label}</div>
                  <div
                    className={cn(
                      'text-xs font-medium',
                      status === 'red' && 'text-status-red',
                      status === 'amber' && 'text-status-amber',
                      status === 'green' && 'text-status-green',
                      status === 'grey' && 'text-muted-foreground',
                    )}
                  >
                    {STATUS_LABEL[status]}
                  </div>
                </div>
              </div>
            </Hint>
          );
        })}
      </div>
      <div className="border-t border-border bg-surface-sunken px-3 py-1.5">
        <p className="text-2xs text-muted-foreground">{regime.summary}</p>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Staleness banner
// ---------------------------------------------------------------------------

export function StalenessNotice({ staleness }: { staleness: DashboardPayload['staleness'] }) {
  if (staleness.length === 0) return null;

  return (
    <div className="flex items-start gap-2 border border-status-amber/30 bg-status-amber/5 px-3 py-2 text-2xs">
      <AlertTriangle className="mt-px h-3 w-3 shrink-0 text-status-amber" />
      <div className="min-w-0">
        <span className="font-medium text-status-amber">Overdue series. </span>
        <span className="text-muted-foreground">
          {staleness
            .map((s) => `${s.shortName} (${s.daysOld === Number.MAX_SAFE_INTEGER ? 'never' : `${s.daysOld}d`})`)
            .join(', ')}
          . These have not been refreshed within their expected publication window — check{' '}
          <Link href="/terminal/system" className="underline underline-offset-2 hover:text-foreground">
            pipeline health
          </Link>
          .
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

const IMPORTANCE_TONE: Record<CalendarEvent['importance'], string> = {
  CRITICAL: 'text-status-red',
  HIGH: 'text-status-amber',
  MEDIUM: 'text-muted-foreground',
  LOW: 'text-muted-foreground/60',
};

const REGION_LABEL: Record<string, string> = {
  IN: 'IN',
  US: 'US',
  EU: 'EU',
  CN: 'CN',
  GLOBAL: 'GL',
};

export function CalendarRow({ event, showCountdown = true }: { event: CalendarEvent; showCountdown?: boolean }) {
  const now = useNow(1_000);
  const scheduled = new Date(event.scheduledAt);

  return (
    <div className="flex items-center gap-2.5 border-b border-border px-3 py-1.5 text-xs last:border-b-0">
      <span
        className={cn(
          'w-5 shrink-0 text-center text-[9px] font-semibold uppercase tracking-label',
          IMPORTANCE_TONE[event.importance],
        )}
        title={`${event.importance} importance`}
      >
        {REGION_LABEL[event.region] ?? event.region}
      </span>

      <div className="min-w-0 flex-1">
        <div className="truncate text-foreground/90">{event.title}</div>
        <div className="truncate text-2xs text-muted-foreground">
          {formatDate(scheduled)}
          {event.period ? ` · ${event.period}` : ''}
          {event.sourceName ? ` · ${event.sourceName}` : ''}
        </div>
      </div>

      {event.actual !== null ? (
        <div className="shrink-0 text-right">
          <div className="tnum text-xs font-medium">{formatNumber(event.actual, 2)}</div>
          {event.previous !== null ? (
            <div className="tnum text-2xs text-muted-foreground">prev {formatNumber(event.previous, 2)}</div>
          ) : null}
        </div>
      ) : showCountdown ? (
        <div className="shrink-0 text-right">
          <div className="tnum text-2xs font-medium text-primary">{countdown(scheduled, now)}</div>
          {event.consensus !== null ? (
            <div className="tnum text-2xs text-muted-foreground">cons {formatNumber(event.consensus, 2)}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function UpcomingPanel({ events }: { events: CalendarEvent[] }) {
  return (
    <Panel>
      <PanelHeader
        title="Next releases"
        subtitle="Countdown to the prints that move the market"
        actions={
          <Link
            href="/terminal/calendar"
            className="flex items-center gap-0.5 text-2xs text-muted-foreground hover:text-foreground"
          >
            Full calendar
            <ArrowUpRight className="h-2.5 w-2.5" />
          </Link>
        }
      />
      <div>
        {events.length === 0 ? (
          <p className="px-3 py-6 text-center text-2xs text-muted-foreground">
            No scheduled releases in the window.
          </p>
        ) : (
          events.map((event) => <CalendarRow key={event.id} event={event} />)
        )}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// News
// ---------------------------------------------------------------------------

const CATEGORY_TONE: Record<NewsItemPayload['category'], string> = {
  MARKETS: 'accent',
  ECONOMY: 'default',
  POLICY: 'warn',
  GLOBAL: 'default',
  CORPORATE: 'muted',
  BANKING: 'default',
};

export function NewsRow({ item }: { item: NewsItemPayload }) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer noopener"
      className="group flex gap-2.5 border-b border-border px-3 py-2 transition-colors last:border-b-0 hover:bg-surface-raised"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Badge variant={CATEGORY_TONE[item.category] as 'default'} className="shrink-0">
            {item.category}
          </Badge>
          <span className="truncate text-2xs text-muted-foreground">
            {item.sourceName} · {relativeTime(item.publishedAt)}
          </span>
        </div>
        <p className="mt-1 text-xs leading-snug text-foreground/90 group-hover:text-foreground">
          {item.headline}
        </p>
        {item.summary ? (
          <p className="mt-0.5 line-clamp-2 text-2xs leading-relaxed text-muted-foreground">
            {item.summary}
          </p>
        ) : null}
      </div>
      <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
    </a>
  );
}

// ---------------------------------------------------------------------------
// Loading and empty states
// ---------------------------------------------------------------------------

export function PanelSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <Panel className={cn('p-3', className)}>
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-muted" />
            <div className="h-2.5 flex-1 bg-muted/70" />
            <div className="h-2.5 w-16 bg-muted/50" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function CardGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <Panel key={i} className="h-[168px] p-3">
          <div className="h-2.5 w-24 bg-muted/70" />
          <div className="mt-3 h-6 w-32 bg-muted/60" />
          <div className="mt-2 h-2 w-20 bg-muted/40" />
          <div className="mt-5 h-10 w-full bg-muted/30" />
        </Panel>
      ))}
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Panel className="flex flex-col items-center gap-2 p-8 text-center">
      <AlertTriangle className="h-5 w-5 text-status-amber" />
      <p className="text-xs text-foreground">Could not load this panel.</p>
      <p className="max-w-md text-2xs text-muted-foreground">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 border border-border px-2 py-1 text-2xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          Retry
        </button>
      ) : null}
    </Panel>
  );
}

export function LastUpdated({ at }: { at: string | null | undefined }) {
  return (
    <span className="flex items-center gap-1 text-2xs text-muted-foreground">
      <Clock3 className="h-2.5 w-2.5" />
      {at ? relativeTime(at) : '—'}
    </span>
  );
}
