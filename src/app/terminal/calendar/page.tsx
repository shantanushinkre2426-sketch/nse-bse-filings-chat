'use client';

import * as React from 'react';

import { PageFrame } from '@/components/layout/shell';
import { CalendarRow, ErrorPanel, PanelSkeleton } from '@/components/terminal/panels';
import { Panel, PanelHeader } from '@/components/ui/primitives';
import { useCalendar, useNow } from '@/hooks/use-terminal';
import { countdown, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CalendarEvent } from '@/types/api';

/**
 * Economic calendar.
 *
 * Grouped by day rather than listed flat, because the question is always
 * "what lands this week", and a critical print on Thursday matters more than
 * its position in a chronological list suggests.
 */

const REGION_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'IN', label: 'India' },
  { key: 'US', label: 'US' },
  { key: 'EU', label: 'Euro area' },
  { key: 'CN', label: 'China' },
] as const;

function groupByDay(events: CalendarEvent[]): { day: string; events: CalendarEvent[] }[] {
  const map = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const day = event.scheduledAt.slice(0, 10);
    const list = map.get(day) ?? [];
    list.push(event);
    map.set(day, list);
  }
  return Array.from(map.entries())
    .map(([day, list]) => ({ day, events: list }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

function dayLabel(day: string, now: Date): string {
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  if (day === today) return 'Today';
  if (day === tomorrow) return 'Tomorrow';
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export default function CalendarPage() {
  const now = useNow(30_000);
  const [region, setRegion] = React.useState<string>('all');
  const query = useCalendar({ limit: 120, days: 120, includePast: true });

  const upcoming = React.useMemo(() => {
    const events = query.data?.upcoming ?? [];
    return region === 'all' ? events : events.filter((e) => e.region === region);
  }, [query.data, region]);

  const grouped = React.useMemo(() => groupByDay(upcoming), [upcoming]);
  const next = upcoming[0];

  return (
    <PageFrame
      title="Economic Calendar"
      subtitle="Scheduled releases, with countdown, consensus and the previous print"
      actions={
        <div className="flex items-center border border-border">
          {REGION_FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => setRegion(filter.key)}
              className={cn(
                'px-1.5 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                region === filter.key
                  ? 'bg-surface-raised text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
      }
    >
      {query.isError ? (
        <ErrorPanel message={(query.error as Error).message} onRetry={() => query.refetch()} />
      ) : query.isLoading ? (
        <div className="space-y-3">
          <PanelSkeleton rows={6} />
          <PanelSkeleton rows={6} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            {next ? (
              <Panel className="bg-surface-raised">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="label-eyebrow">Next release</div>
                    <div className="mt-0.5 truncate text-sm font-medium">{next.title}</div>
                    <div className="text-2xs text-muted-foreground">
                      {formatDate(next.scheduledAt)}
                      {next.period ? ` · ${next.period}` : ''}
                      {next.sourceName ? ` · ${next.sourceName}` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tnum text-2xl font-semibold tracking-tight text-primary">
                      {countdown(next.scheduledAt, now)}
                    </div>
                    <div className="label-eyebrow">{next.importance}</div>
                  </div>
                </div>
              </Panel>
            ) : null}

            {grouped.length === 0 ? (
              <Panel className="p-8 text-center text-2xs text-muted-foreground">
                No scheduled releases match this filter.
              </Panel>
            ) : (
              grouped.map((group) => (
                <Panel key={group.day}>
                  <PanelHeader
                    title={dayLabel(group.day, now)}
                    subtitle={`${group.events.length} release${group.events.length === 1 ? '' : 's'}`}
                  />
                  <div>
                    {group.events.map((event) => (
                      <CalendarRow key={event.id} event={event} />
                    ))}
                  </div>
                </Panel>
              ))
            )}
          </div>

          <aside className="space-y-3">
            <Panel>
              <PanelHeader
                title="Recently released"
                subtitle="Actual against the prior print"
              />
              <div>
                {(query.data?.recent ?? []).length === 0 ? (
                  <p className="px-3 py-5 text-center text-2xs text-muted-foreground">
                    Nothing released yet in the window.
                  </p>
                ) : (
                  (query.data?.recent ?? []).map((event) => (
                    <CalendarRow key={event.id} event={event} showCountdown={false} />
                  ))
                )}
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="How to read this" />
              <div className="space-y-2 p-3 text-2xs leading-relaxed text-muted-foreground">
                <p>
                  <span className="text-status-red">Critical</span> events reprice the curve and the
                  rupee: CPI, GDP, MPC decisions, FOMC, US CPI and payrolls.
                </p>
                <p>
                  Recurring Indian releases follow the statutory calendar — CPI and IIP on the 12th,
                  WPI on the 14th, trade data around the 15th, GST on the 1st. Dates falling on a
                  weekend move to the next working day.
                </p>
                <p>
                  Committee-set dates (MPC, FOMC, Budget) are fixed entries taken from the
                  publishing institution's own schedule.
                </p>
              </div>
            </Panel>
          </aside>
        </div>
      )}
    </PageFrame>
  );
}
