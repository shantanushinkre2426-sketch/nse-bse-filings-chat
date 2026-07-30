import 'dotenv/config';

import { PrismaClient, type Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

import { expandBaseline, BASELINE_BY_CODE } from '../src/data/baseline';
import { FIXED_RELEASES, generateReleases } from '../src/data/calendar';
import { INDICATORS } from '../src/data/indicators';
import { SOURCES } from '../src/data/sources';

/**
 * Idempotent seed.
 *
 * Loads reference data (sources, indicator catalogue, calendar), the bundled
 * baseline history, and a demo account so a fresh clone is usable immediately.
 * Safe to re-run: everything is an upsert or a skipDuplicates insert.
 */

const prisma = new PrismaClient();

const BATCH = 2_000;

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function parseIsoDate(input: string): Date {
  return new Date(`${input.slice(0, 10)}T00:00:00.000Z`);
}

/**
 * Expected publication date of the next print, from the source's typical lag
 * and the series' cadence. Refined by the calendar for series that have one.
 */
function nextReleaseFrom(lastObserved: Date | null, frequency: string, lagDays: number): Date | null {
  if (!lastObserved) return null;
  const next = new Date(lastObserved.getTime());
  switch (frequency) {
    case 'ANNUAL': next.setUTCFullYear(next.getUTCFullYear() + 1); break;
    case 'SEMI_ANNUAL': next.setUTCMonth(next.getUTCMonth() + 6); break;
    case 'QUARTERLY': next.setUTCMonth(next.getUTCMonth() + 3); break;
    case 'MONTHLY': next.setUTCMonth(next.getUTCMonth() + 1); break;
    case 'FORTNIGHTLY': next.setUTCDate(next.getUTCDate() + 14); break;
    case 'WEEKLY': next.setUTCDate(next.getUTCDate() + 7); break;
    case 'DAILY': next.setUTCDate(next.getUTCDate() + 1); break;
    default: return null;
  }
  next.setUTCDate(next.getUTCDate() + lagDays);
  return next;
}

async function seedSources(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const source of SOURCES) {
    const row = await prisma.source.upsert({
      where: { code: source.code },
      create: source,
      update: {
        name: source.name,
        shortName: source.shortName,
        tier: source.tier,
        homepage: source.homepage,
        datasetUrl: source.datasetUrl,
        licence: source.licence,
        typicalLagDays: source.typicalLagDays,
      },
      select: { id: true, code: true },
    });
    ids.set(row.code, row.id);
  }
  console.log(`  sources           ${ids.size}`);
  return ids;
}

async function seedIndicators(sourceIds: Map<string, string>): Promise<Map<string, string>> {
  const ids = new Map<string, string>();

  for (const seed of INDICATORS) {
    const sourceId = sourceIds.get(seed.sourceCode);
    if (!sourceId) throw new Error(`Indicator ${seed.code} references unknown source ${seed.sourceCode}`);

    const data = {
      name: seed.name,
      shortName: seed.shortName,
      description: seed.description ?? null,
      methodology: seed.methodology ?? null,
      category: seed.category,
      subCategory: seed.subCategory ?? null,
      unit: seed.unit,
      frequency: seed.frequency,
      polarity: seed.polarity ?? 'NEUTRAL',
      decimals: seed.decimals ?? 2,
      seasonallyAdjusted: seed.seasonallyAdjusted ?? false,
      isKeyIndicator: seed.isKeyIndicator ?? false,
      displayOrder: seed.displayOrder ?? 1000,
      thresholdGreen: seed.thresholdGreen ?? null,
      thresholdAmber: seed.thresholdAmber ?? null,
      sourceId,
      connector: seed.connector ?? null,
      providerRef: seed.providerRef ?? null,
      fallbackRefs: seed.fallbackRefs ?? [],
    } satisfies Omit<Prisma.IndicatorUncheckedCreateInput, 'code'>;

    const row = await prisma.indicator.upsert({
      where: { code: seed.code },
      create: { code: seed.code, ...data },
      update: data,
      select: { id: true, code: true },
    });
    ids.set(row.code, row.id);
  }

  console.log(`  indicators        ${ids.size}`);
  return ids;
}

async function seedObservations(indicatorIds: Map<string, string>): Promise<void> {
  const rows: Prisma.ObservationCreateManyInput[] = [];
  let seriesCount = 0;

  for (const [code, indicatorId] of indicatorIds) {
    const baseline = BASELINE_BY_CODE.get(code);
    if (!baseline) continue;

    const points = expandBaseline(baseline);
    if (points.length === 0) continue;
    seriesCount += 1;

    for (const point of points) {
      rows.push({
        indicatorId,
        date: parseIsoDate(point.date),
        // The bundled dataset is a single vintage — the day it shipped.
        vintage: parseIsoDate(point.date),
        value: point.value,
      });
    }
  }

  let written = 0;
  for (const batch of chunk(rows, BATCH)) {
    const result = await prisma.observation.createMany({ data: batch, skipDuplicates: true });
    written += result.count;
  }
  console.log(`  observations      ${written} across ${seriesCount} series`);
}

async function refreshIndicatorFreshness(): Promise<void> {
  const indicators = await prisma.indicator.findMany({
    select: { id: true, frequency: true, source: { select: { typicalLagDays: true } } },
  });

  for (const indicator of indicators) {
    const latest = await prisma.observation.findFirst({
      where: { indicatorId: indicator.id },
      orderBy: { date: 'desc' },
      select: { date: true },
    });

    await prisma.indicator.update({
      where: { id: indicator.id },
      data: {
        lastObservedAt: latest?.date ?? null,
        lastRefreshedAt: new Date(),
        nextReleaseAt: nextReleaseFrom(
          latest?.date ?? null,
          indicator.frequency,
          indicator.source.typicalLagDays ?? 0,
        ),
      },
    });
  }
  console.log(`  freshness         ${indicators.length} indicators`);
}

async function seedCalendar(indicatorIds: Map<string, string>): Promise<void> {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
  const generated = generateReleases(from, 14);

  let count = 0;

  for (const event of generated) {
    const indicatorId = event.indicatorCode ? indicatorIds.get(event.indicatorCode) : undefined;

    // Natural key: same title, same scheduled instant.
    const existing = await prisma.releaseEvent.findFirst({
      where: { title: event.title, scheduledAt: event.scheduledAt },
      select: { id: true },
    });
    if (existing) continue;

    await prisma.releaseEvent.create({
      data: {
        title: event.title,
        region: event.region,
        indicatorId: indicatorId ?? null,
        scheduledAt: event.scheduledAt,
        period: event.period,
        importance: event.importance,
        sourceName: event.sourceName,
        sourceUrl: event.sourceUrl ?? null,
      },
    });
    count += 1;
  }

  for (const event of FIXED_RELEASES) {
    const scheduledAt = new Date(event.scheduledAt);
    const existing = await prisma.releaseEvent.findFirst({
      where: { title: event.title, scheduledAt },
      select: { id: true },
    });
    if (existing) continue;

    await prisma.releaseEvent.create({
      data: {
        title: event.title,
        region: event.region,
        indicatorId: event.indicatorCode ? indicatorIds.get(event.indicatorCode) ?? null : null,
        scheduledAt,
        period: event.period ?? null,
        importance: event.importance,
        sourceName: event.sourceName,
        notes: event.notes ?? null,
      },
    });
    count += 1;
  }

  console.log(`  calendar events   ${count} new`);
}

/**
 * Backfill `previous` and `consensus` on past calendar entries from the actual
 * series, so the calendar shows a real prior print rather than a blank column.
 */
async function backfillCalendarActuals(): Promise<void> {
  const events = await prisma.releaseEvent.findMany({
    where: { indicatorId: { not: null }, actual: null },
    select: { id: true, indicatorId: true, scheduledAt: true },
    take: 500,
  });

  let updated = 0;
  for (const event of events) {
    if (!event.indicatorId || event.scheduledAt > new Date()) continue;

    const prints = await prisma.observation.findMany({
      where: { indicatorId: event.indicatorId, date: { lte: event.scheduledAt } },
      orderBy: { date: 'desc' },
      take: 2,
      select: { value: true },
    });
    if (prints.length === 0) continue;

    await prisma.releaseEvent.update({
      where: { id: event.id },
      data: { actual: prints[0].value, previous: prints[1]?.value ?? null },
    });
    updated += 1;
  }
  console.log(`  calendar actuals  ${updated} backfilled`);
}

async function seedDemoUser(indicatorIds: Map<string, string>): Promise<void> {
  const email = 'analyst@indiamacro.dev';
  const passwordHash = await bcrypt.hash('terminal', 10);

  const user = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      name: 'Demo Analyst',
      passwordHash,
      role: 'ADMIN',
      organisation: 'India Macro Terminal',
      settings: { create: {} },
    },
    update: { passwordHash },
    select: { id: true },
  });

  const pinned = ['IN.CPI.HEADLINE.YOY', 'IN.GSEC.10Y', 'IN.USDINR', 'IN.NIFTY50'];
  for (const [position, code] of pinned.entries()) {
    const indicatorId = indicatorIds.get(code);
    if (!indicatorId) continue;
    await prisma.pinnedIndicator.upsert({
      where: { userId_indicatorId: { userId: user.id, indicatorId } },
      create: { userId: user.id, indicatorId, position },
      update: { position },
    });
  }

  // A couple of alerts so the alerts board is not empty on first login.
  const alertSeeds: { code: string; name: string; operator: 'ABOVE' | 'BELOW'; threshold: number }[] = [
    { code: 'IN.CPI.HEADLINE.YOY', name: 'CPI breaches the upper tolerance band', operator: 'ABOVE', threshold: 6 },
    { code: 'IN.GSEC.10Y', name: '10Y yield spikes above 7%', operator: 'ABOVE', threshold: 7 },
    { code: 'IN.USDINR', name: 'Rupee weaker than 90', operator: 'ABOVE', threshold: 90 },
    { code: 'IN.FOREX.RESERVES', name: 'Reserves fall below US$650bn', operator: 'BELOW', threshold: 650 },
  ];

  for (const seed of alertSeeds) {
    const indicatorId = indicatorIds.get(seed.code);
    if (!indicatorId) continue;
    const existing = await prisma.alert.findFirst({
      where: { userId: user.id, indicatorId, name: seed.name },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.alert.create({
      data: {
        userId: user.id,
        indicatorId,
        name: seed.name,
        operator: seed.operator,
        threshold: seed.threshold,
      },
    });
  }

  console.log('  demo user         analyst@indiamacro.dev / terminal');
}

async function main(): Promise<void> {
  console.log('Seeding India Macro Terminal…');
  const sourceIds = await seedSources();
  const indicatorIds = await seedIndicators(sourceIds);
  await seedObservations(indicatorIds);
  await refreshIndicatorFreshness();
  await seedCalendar(indicatorIds);
  await backfillCalendarActuals();
  await seedDemoUser(indicatorIds);
  console.log('Done.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    // Explicit exit: the seed is a one-shot process and must not hang CI.
    process.exit(process.exitCode === 1 ? 1 : 0);
  });
