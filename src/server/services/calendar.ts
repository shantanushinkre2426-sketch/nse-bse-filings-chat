import type { Prisma } from '@prisma/client';

import { cached, TTL } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { UNIT_LABEL } from '@/lib/format';
import { stableKey } from '@/lib/utils';
import type { CalendarEvent } from '@/types/api';

/**
 * Economic calendar reads.
 *
 * The calendar is the terminal's clock: it answers "what moves the market this
 * week" and provides the countdown, consensus and prior print for each event.
 */

function toPayload(row: {
  id: string;
  title: string;
  region: string;
  scheduledAt: Date;
  period: string | null;
  importance: CalendarEvent['importance'];
  consensus: number | null;
  previous: number | null;
  actual: number | null;
  unitLabel: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  notes: string | null;
  indicator: { code: string; unit: keyof typeof UNIT_LABEL } | null;
}): CalendarEvent {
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

const SELECT = {
  id: true,
  title: true,
  region: true,
  scheduledAt: true,
  period: true,
  importance: true,
  consensus: true,
  previous: true,
  actual: true,
  unitLabel: true,
  sourceName: true,
  sourceUrl: true,
  notes: true,
  indicator: { select: { code: true, unit: true } },
} satisfies Prisma.ReleaseEventSelect;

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
    const where: Prisma.ReleaseEventWhereInput = { scheduledAt: { gte: new Date() } };
    if (query.region) where.region = query.region;
    if (query.importance?.length) where.importance = { in: query.importance };
    if (query.days) {
      where.scheduledAt = {
        gte: new Date(),
        lte: new Date(Date.now() + query.days * 86_400_000),
      };
    }

    const rows = await prisma.releaseEvent.findMany({
      where,
      orderBy: { scheduledAt: 'asc' },
      take: query.limit ?? 30,
      select: SELECT,
    });
    return rows.map(toPayload);
  });
}

export async function getRecentEvents(limit = 20): Promise<CalendarEvent[]> {
  return cached(`calendar:recent:${limit}`, TTL.macro, async () => {
    const rows = await prisma.releaseEvent.findMany({
      where: { scheduledAt: { lt: new Date() } },
      orderBy: { scheduledAt: 'desc' },
      take: limit,
      select: SELECT,
    });
    return rows.map(toPayload);
  });
}

/** The next occurrence for a specific indicator, used on its detail page. */
export async function getNextReleaseFor(indicatorCode: string): Promise<CalendarEvent | null> {
  const row = await prisma.releaseEvent.findFirst({
    where: { indicator: { code: indicatorCode }, scheduledAt: { gte: new Date() } },
    orderBy: { scheduledAt: 'asc' },
    select: SELECT,
  });
  return row ? toPayload(row) : null;
}
