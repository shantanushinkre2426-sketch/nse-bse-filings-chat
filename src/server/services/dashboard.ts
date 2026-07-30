import { cached, TTL } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { codesForSection, SECTION_BY_SLUG, type SectionDef } from '@/lib/sections';
import type { DashboardPayload, IndicatorCard, SectionPayload, TrafficLight } from '@/types/api';

import { getIndicatorCards } from './series';
import { worstStatus } from './indicator-status';
import { getUpcomingEvents } from './calendar';

/**
 * Dashboard assembly.
 *
 * The executive board is the most expensive read in the application — 17 cards,
 * each needing full history for its percentile — so it is cached as a single
 * payload and invalidated wholesale by the ETL pipeline whenever any series
 * changes.
 */

/** Order the executive grid is presented in; mirrors `displayOrder`. */
const MARKET_SNAPSHOT_CODES = [
  'IN.NIFTY50',
  'IN.SENSEX',
  'IN.BANKNIFTY',
  'IN.INDIAVIX',
  'IN.USDINR',
  'IN.GSEC.10Y',
  'GLOBAL.OIL.BRENT',
  'GLOBAL.DXY',
];

/** Which key indicators feed each pillar of the regime strip. */
const REGIME_PILLARS: Record<keyof Omit<DashboardPayload['regime'], 'summary'>, string[]> = {
  growth: ['IN.GDP.REAL.GROWTH', 'IN.IIP.YOY', 'IN.PMI.MANUFACTURING', 'IN.PMI.SERVICES'],
  inflation: ['IN.CPI.HEADLINE.YOY', 'IN.CPI.CORE.YOY'],
  external: ['IN.CAD.PCT.GDP', 'IN.FOREX.RESERVES', 'IN.USDINR'],
  financial: ['IN.BANK.CREDIT.GROWTH', 'IN.INDIAVIX', 'IN.GSEC.10Y'],
  fiscal: ['IN.FISCAL.DEFICIT.PCT.GDP'],
};

const PILLAR_LABEL: Record<string, string> = {
  growth: 'growth',
  inflation: 'inflation',
  external: 'the external account',
  financial: 'financial conditions',
  fiscal: 'the fiscal position',
};

/**
 * One-sentence regime read.
 *
 * Deliberately mechanical — it states which pillars are flashing rather than
 * offering a view. The AI daily brief is where interpretation belongs.
 */
function describeRegime(pillars: Record<string, TrafficLight>): string {
  const red = Object.entries(pillars).filter(([, s]) => s === 'red').map(([k]) => PILLAR_LABEL[k]);
  const amber = Object.entries(pillars).filter(([, s]) => s === 'amber').map(([k]) => PILLAR_LABEL[k]);

  if (red.length === 0 && amber.length === 0) {
    return 'All five pillars are inside their comfort bands.';
  }
  const parts: string[] = [];
  if (red.length) parts.push(`${red.join(', ')} outside tolerance`);
  if (amber.length) parts.push(`${amber.join(', ')} on watch`);

  const body = parts.join('; ');
  const sentence = body.charAt(0).toUpperCase() + body.slice(1);
  return `${sentence}. Everything else is inside its comfort band.`;
}

function daysBetween(a: Date, b: Date): number {
  return Math.floor((a.getTime() - b.getTime()) / 86_400_000);
}

/**
 * Series whose latest observation is materially older than their cadence
 * implies. Surfaced so a stale feed is visible rather than silently wrong.
 */
async function computeStaleness(): Promise<DashboardPayload['staleness']> {
  const tolerance: Record<string, number> = {
    DAILY: 5,
    WEEKLY: 14,
    FORTNIGHTLY: 28,
    MONTHLY: 55,
    QUARTERLY: 150,
    SEMI_ANNUAL: 260,
    ANNUAL: 500,
    IRREGULAR: 400,
  };

  const indicators = await prisma.indicator.findMany({
    where: { isKeyIndicator: true },
    select: { code: true, shortName: true, frequency: true, lastObservedAt: true },
  });

  const now = new Date();
  return indicators
    .map((i) => ({
      code: i.code,
      shortName: i.shortName,
      lastObservedAt: i.lastObservedAt ? i.lastObservedAt.toISOString() : null,
      daysOld: i.lastObservedAt ? daysBetween(now, i.lastObservedAt) : Number.MAX_SAFE_INTEGER,
    }))
    .filter((row, index) => row.daysOld > (tolerance[indicators[index].frequency] ?? 60))
    .sort((a, b) => b.daysOld - a.daysOld)
    .slice(0, 6);
}

export async function getDashboard(): Promise<DashboardPayload> {
  return cached('board:executive', TTL.board, async () => {
    const keyIndicators = await prisma.indicator.findMany({
      where: { isKeyIndicator: true },
      orderBy: { displayOrder: 'asc' },
      select: { code: true },
    });

    const [cards, marketSnapshot, upcoming, staleness] = await Promise.all([
      getIndicatorCards(keyIndicators.map((i) => i.code)),
      getIndicatorCards(MARKET_SNAPSHOT_CODES),
      getUpcomingEvents({ limit: 8 }),
      computeStaleness(),
    ]);

    const byCode = new Map(cards.map((c) => [c.meta.code, c]));
    const extra = await getIndicatorCards(
      Array.from(new Set(Object.values(REGIME_PILLARS).flat())).filter((c) => !byCode.has(c)),
    );
    for (const card of extra) byCode.set(card.meta.code, card);

    const pillars = Object.fromEntries(
      Object.entries(REGIME_PILLARS).map(([pillar, codes]) => [
        pillar,
        worstStatus(codes.map((c) => byCode.get(c)?.status ?? 'grey')),
      ]),
    ) as Record<keyof typeof REGIME_PILLARS, TrafficLight>;

    return {
      cards,
      asOf: new Date().toISOString(),
      regime: { ...pillars, summary: describeRegime(pillars) },
      marketSnapshot,
      upcoming,
      staleness,
    } satisfies DashboardPayload;
  });
}

export async function getSection(slug: string): Promise<SectionPayload | null> {
  const section = SECTION_BY_SLUG.get(slug);
  if (!section) return null;

  return cached(`section:${slug}`, TTL.board, async () => {
    const cards = await getIndicatorCards(codesForSection(section));
    return {
      key: section.key,
      title: section.title,
      subtitle: section.subtitle,
      cards,
      groups: section.groups.map((g) => ({ name: g.name, codes: g.codes })),
      generatedAt: new Date().toISOString(),
    } satisfies SectionPayload;
  });
}

/** Cards for one section grouped exactly as the section defines them. */
export function groupCards(
  section: SectionDef,
  cards: IndicatorCard[],
): { name: string; cards: IndicatorCard[] }[] {
  const byCode = new Map(cards.map((c) => [c.meta.code, c]));
  return section.groups.map((group) => ({
    name: group.name,
    cards: group.codes
      .map((code) => byCode.get(code))
      .filter((c): c is IndicatorCard => c !== undefined),
  }));
}
