import Anthropic from '@anthropic-ai/sdk';

import { cached, TTL } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { env, features } from '@/lib/env';
import { formatDelta, formatPeriod, formatValue, UNIT_SUFFIX } from '@/lib/format';
import { log } from '@/lib/logger';
import { isoDate } from '@/lib/utils';

import { getDashboard } from './dashboard';
import { getUpcomingEvents } from './calendar';

/**
 * AI layer.
 *
 * Two hard rules shape this module:
 *
 *   1. The model never invents numbers. Every request is grounded on a context
 *      block assembled from the database, and the system prompt forbids
 *      figures that are not in it.
 *   2. Without an API key the terminal still answers. `deterministicBrief`
 *      produces a rules-based summary from the same context, clearly labelled
 *      as such, so the AI panels are never empty boxes.
 */

const logger = log('ai');

const SYSTEM_PROMPT = `You are the resident macro strategist on India Macro Terminal, writing for portfolio managers, economists and policy analysts who read this before the market opens.

Rules you must follow:
- Use ONLY the figures in the CONTEXT block. Never state a number that is not there. If something is not in the context, say it is not available on the terminal.
- Lead with the conclusion. No preamble, no restating the question.
- Be specific and quantitative: cite the level, the change and the reference period.
- Distinguish signal from noise. Say when a move is inside normal variation.
- Note when a reading is REFERENCE data (bundled, not a live official print) if you rely on it.
- Write in clean British-English prose. Short paragraphs. Markdown headings only when the answer runs long.
- No hedging boilerplate, no "as an AI", no disclaimers about volatility being inherent to markets.
- Where a mechanism matters (transmission from oil to the current account, from the Fed to portfolio flows), state it in one clause, not a paragraph.`;

export interface GroundingContext {
  asOf: string;
  lines: string[];
  /** Codes included, so the response can be audited against its inputs. */
  codes: string[];
}

/**
 * Assemble the grounding block.
 *
 * Compact by design: one line per indicator with level, change, period,
 * percentile and status. That is enough for the model to reason and cheap
 * enough to send on every request.
 */
export async function buildContext(): Promise<GroundingContext> {
  const dashboard = await getDashboard();
  const upcoming = await getUpcomingEvents({ limit: 6 });

  const lines: string[] = [];
  const codes: string[] = [];

  lines.push(`AS OF: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('KEY INDICATORS (value | change vs previous | period | percentile of own history | status):');

  for (const card of dashboard.cards) {
    codes.push(card.meta.code);
    const pct = card.stats.percentile === null ? '—' : `${card.stats.percentile.toFixed(0)}th`;
    const flag = card.meta.isReferenceData ? ' [REFERENCE]' : '';
    lines.push(
      `- ${card.meta.name} (${card.meta.code}): ${card.display.value} | ${card.display.change} | ${card.display.period} | ${pct} | ${card.status}${flag} | source ${card.meta.source.shortName}`,
    );
  }

  lines.push('');
  lines.push('MARKETS:');
  for (const card of dashboard.marketSnapshot) {
    codes.push(card.meta.code);
    lines.push(
      `- ${card.meta.shortName}: ${card.display.value} (${card.display.changePercent} on the session)`,
    );
  }

  lines.push('');
  lines.push(`REGIME: ${dashboard.regime.summary}`);
  lines.push(
    `Pillars — growth ${dashboard.regime.growth}, inflation ${dashboard.regime.inflation}, external ${dashboard.regime.external}, financial ${dashboard.regime.financial}, fiscal ${dashboard.regime.fiscal}.`,
  );

  lines.push('');
  lines.push('UPCOMING RELEASES:');
  for (const event of upcoming) {
    lines.push(
      `- ${event.scheduledAt.slice(0, 16).replace('T', ' ')}Z ${event.title}${event.period ? ` (${event.period})` : ''} — ${event.importance}`,
    );
  }

  return { asOf: dashboard.asOf, lines, codes: Array.from(new Set(codes)) };
}

/** Extended context for questions that need a specific series' history. */
export async function buildSeriesContext(codes: string[], points = 24): Promise<string[]> {
  const lines: string[] = [];

  for (const code of codes.slice(0, 6)) {
    const indicator = await prisma.indicator.findUnique({
      where: { code },
      select: { code: true, name: true, unit: true, decimals: true, frequency: true },
    });
    if (!indicator) continue;

    const rows = await prisma.observation.findMany({
      where: { indicator: { code } , isForecast: false },
      orderBy: [{ date: 'desc' }, { vintage: 'desc' }],
      take: points * 2,
      select: { date: true, value: true },
    });

    const seen = new Set<string>();
    const series: string[] = [];
    for (const row of rows) {
      const key = isoDate(row.date);
      if (seen.has(key)) continue;
      seen.add(key);
      series.push(
        `${formatPeriod(row.date, indicator.frequency)}=${formatValue(row.value, indicator.unit, indicator.decimals)}`,
      );
      if (series.length >= points) break;
    }

    lines.push(`${indicator.name} (${indicator.code}), most recent first: ${series.join(', ')}`);
  }

  return lines;
}

function client(): Anthropic | null {
  const key = env().ANTHROPIC_API_KEY;
  if (!key) return null;
  return new Anthropic({ apiKey: key });
}

export interface AiAnswer {
  answer: string;
  model: string;
  grounded: boolean;
  /** True when produced by the deterministic fallback rather than a model. */
  deterministic: boolean;
  contextCodes: string[];
}

/**
 * Rules-based fallback.
 *
 * Not a stub: it reads the same context and produces a genuinely useful,
 * if mechanical, macro summary. Labelled so nobody mistakes it for analysis.
 */
export function deterministicBrief(context: GroundingContext, dashboard: Awaited<ReturnType<typeof getDashboard>>): string {
  const red = dashboard.cards.filter((c) => c.status === 'red');
  const amber = dashboard.cards.filter((c) => c.status === 'amber');
  const movers = [...dashboard.cards]
    .filter((c) => c.stats.changePercent !== null)
    .sort((a, b) => Math.abs(b.stats.changePercent!) - Math.abs(a.stats.changePercent!))
    .slice(0, 4);

  const parts: string[] = [];

  parts.push('## Macro state\n');
  parts.push(`${dashboard.regime.summary}\n`);

  if (red.length) {
    parts.push('## Outside tolerance\n');
    for (const c of red) {
      parts.push(`- **${c.meta.name}** at ${c.display.value} (${c.display.period}). ${c.statusReason}`);
    }
    parts.push('');
  }

  if (amber.length) {
    parts.push('## On watch\n');
    for (const c of amber.slice(0, 6)) {
      parts.push(`- **${c.meta.name}** at ${c.display.value}. ${c.statusReason}`);
    }
    parts.push('');
  }

  if (movers.length) {
    parts.push('## Largest moves versus the previous print\n');
    for (const c of movers) {
      parts.push(
        `- **${c.meta.name}**: ${c.display.value}, ${c.display.changePercent} versus ${c.display.previous}.`,
      );
    }
    parts.push('');
  }

  if (dashboard.upcoming.length) {
    parts.push('## Next on the calendar\n');
    for (const e of dashboard.upcoming.slice(0, 5)) {
      parts.push(`- ${e.scheduledAt.slice(0, 10)} — ${e.title}${e.period ? ` (${e.period})` : ''}`);
    }
    parts.push('');
  }

  parts.push(
    '---\n\n*Generated without a language model: this is a rules-based summary of threshold breaches and the largest moves. Configure `ANTHROPIC_API_KEY` for written analysis.*',
  );

  return parts.join('\n');
}

/** Answer a free-form question grounded on terminal data. */
export async function ask(question: string, extraCodes: string[] = []): Promise<AiAnswer> {
  const context = await buildContext();
  const seriesLines = extraCodes.length ? await buildSeriesContext(extraCodes) : [];

  const anthropic = client();
  if (!anthropic) {
    const dashboard = await getDashboard();
    return {
      answer: `**AI analysis is not configured on this deployment.**\n\nHere is the current macro state from the terminal's own data:\n\n${deterministicBrief(context, dashboard)}`,
      model: 'deterministic',
      grounded: true,
      deterministic: true,
      contextCodes: context.codes,
    };
  }

  const contextBlock = [...context.lines, ...(seriesLines.length ? ['', 'SERIES DETAIL:', ...seriesLines] : [])].join('\n');

  try {
    const response = await anthropic.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: 1_600,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: `<context>\n${contextBlock}\n</context>\n\nQuestion: ${question}`,
        },
      ],
    });

    const answer = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();

    return {
      answer,
      model: response.model,
      grounded: true,
      deterministic: false,
      contextCodes: context.codes,
    };
  } catch (err) {
    logger.error({ err: (err as Error).message }, 'model call failed, falling back');
    const dashboard = await getDashboard();
    return {
      answer: `**The language model could not be reached.** Falling back to the rules-based summary.\n\n${deterministicBrief(context, dashboard)}`,
      model: 'deterministic',
      grounded: true,
      deterministic: true,
      contextCodes: context.codes,
    };
  }
}

/**
 * Daily macro brief.
 *
 * Persisted one per day so every user sees the same note and the model is
 * called once rather than once per page load.
 */
export async function getDailyBrief(force = false): Promise<{ title: string; body: string; createdAt: string; model: string }> {
  const refDate = new Date(`${isoDate(new Date())}T00:00:00.000Z`);

  if (!force) {
    const existing = await prisma.aiReport.findUnique({
      where: { kind_refDate: { kind: 'DAILY_BRIEF', refDate } },
    });
    if (existing) {
      return {
        title: existing.title,
        body: existing.body,
        createdAt: existing.createdAt.toISOString(),
        model: existing.model,
      };
    }
  }

  const result = await ask(
    'Write the morning macro brief for India. Cover, in this order: (1) the two or three things that changed and why they matter; (2) inflation and the policy stance; (3) growth momentum; (4) markets, rates and the rupee; (5) the external and fiscal position only if something moved; (6) what to watch on the calendar. Roughly 400 words.',
  );

  const title = `India Macro Brief — ${isoDate(new Date())}`;

  await prisma.aiReport.upsert({
    where: { kind_refDate: { kind: 'DAILY_BRIEF', refDate } },
    create: {
      kind: 'DAILY_BRIEF',
      title,
      body: result.answer,
      model: result.model,
      refDate,
      context: { codes: result.contextCodes },
    },
    update: { body: result.answer, model: result.model, title },
  });

  return { title, body: result.answer, createdAt: new Date().toISOString(), model: result.model };
}

/** Cached wrapper for the read path. */
export function getCachedDailyBrief() {
  return cached(`ai:brief:${isoDate(new Date())}`, TTL.ai, () => getDailyBrief());
}

export const aiAvailable = () => features().ai;

export { UNIT_SUFFIX, formatDelta };
