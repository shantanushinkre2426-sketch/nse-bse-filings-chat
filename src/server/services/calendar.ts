import { cached, TTL } from '@/lib/cache';
import {
  findNextReleaseFor,
  findRecentReleases,
  findUpcomingReleases,
  type ReleaseRow,
} from '@/server/data-source';
import { UNIT_LABEL } from '@/lib/format';
import { stableKey } from '@/lib/utils';
import type { CalendarEvent } from '@/types/api';

/**
 * Economic calendar reads.
 *
 * The calendar is the terminal's clock: it answers "what moves the market this
 * week" and provides the countdown, consensus and prior print for each event.
 */

function toPayload(row: ReleaseRow): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    region: row.region,
    indicatorCode: row.indicator?.code ?? null,
    scheduledAt: row.scheduledAt.toISOString(),
    period: row.period,
    importance: row.importance,
    consensus: row.consensus,
    previous: row.previous,
    actual: row.actual,
    unitLabel: row.unitLabel ?? (row.indicator ? UNIT_LABEL[row.indicator.unit] : null),
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    notes: row.notes,
    released: row.scheduledAt.getTime() <= Date.now(),
  };
}

export interface CalendarQuery {
  limit?: number;
  region?: string;
  importance?: CalendarEvent['importance'][];
  /** Include events already released, newest first, after the upcoming ones. */
  includePast?: boolean;
  /** Window in days from now. */
  days?: number;
}

export async function getUpcomingEvents(query: CalendarQuery = {}): Promise<CalendarEvent[]> {
  const key = `calendar:upcoming:${stableKey({
    l: query.limit,
    r: query.region,
    i: query.importance,
    d: query.days,
  })}`;

  return cached(key, TTL.macro, async () => {
    const rows = await findUpcomingReleases({
      limit: query.limit ?? 30,
      region: query.region,
      days: query.days,
    });

    const filtered = query.importance?.length
      ? rows.filter((r) => query.importance!.includes(r.importance))
      : rows;

    return filtered.map(toPayload);
  });
}

export async function getRecentEvents(limit = 20): Promise<CalendarEvent[]> {
  return cached(`calendar:recent:${limit}`, TTL.macro, async () => {
    const rows = await findRecentReleases(limit);
    return rows.map(toPayload);
  });
}

/** The next occurrence for a specific indicator, used on its detail page. */
export async function getNextReleaseFor(indicatorCode: string): Promise<CalendarEvent | null> {
  const row = await findNextReleaseFor(indicatorCode);
  return row ? toPayload(row) : null;
}
