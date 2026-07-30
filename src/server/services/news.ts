import { createHash } from 'node:crypto';

import type { NewsCategory } from '@prisma/client';

import { cached, TTL } from '@/lib/cache';
import { prisma } from '@/lib/db';
import { env, features } from '@/lib/env';
import { log } from '@/lib/logger';
import { fetchJson } from '@/server/etl/http';
import type { NewsItemPayload } from '@/types/api';

/**
 * Macro news.
 *
 * Ingests headlines, classifies them into the terminal's six desks, and maps
 * each story to the indicators it bears on so a story can be read next to the
 * series it explains.
 *
 * Classification is keyword-driven rather than model-driven: it is instant,
 * costs nothing, and is auditable. The AI layer adds summaries on top.
 */

const logger = log('news');

interface ClassificationRule {
  category: NewsCategory;
  patterns: RegExp[];
  indicators: string[];
}

/**
 * Ordered — the first match wins, so the more specific desks (policy, banking)
 * are tested before the catch-all economy desk.
 */
const RULES: ClassificationRule[] = [
  {
    category: 'POLICY',
    patterns: [/\bRBI\b/i, /monetary policy/i, /\bMPC\b/i, /repo rate/i, /governor/i, /\bCRR\b/i, /liquidity (adjustment|facility)/i],
    indicators: ['IN.REPO.RATE', 'IN.CRR', 'IN.LAF.NET'],
  },
  {
    category: 'BANKING',
    patterns: [/\bbank(s|ing)?\b/i, /\bNPA\b/i, /credit growth/i, /deposit/i, /\bNBFC\b/i, /lender/i],
    indicators: ['IN.BANK.CREDIT.GROWTH', 'IN.DEPOSIT.GROWTH', 'IN.GNPA.RATIO'],
  },
  {
    category: 'MARKETS',
    patterns: [/\bsensex\b/i, /\bnifty\b/i, /\bequit(y|ies)\b/i, /\bFII\b/i, /\bDII\b/i, /bond yield/i, /rupee/i, /\bIPO\b/i],
    indicators: ['IN.NIFTY50', 'IN.SENSEX', 'IN.FII.NET', 'IN.GSEC.10Y', 'IN.USDINR'],
  },
  {
    category: 'GLOBAL',
    patterns: [/\bfed\b/i, /federal reserve/i, /\bFOMC\b/i, /\bECB\b/i, /\bchina\b/i, /\bopec\b/i, /crude|brent/i, /tariff/i, /\bIMF\b/i],
    indicators: ['US.FEDFUNDS', 'GLOBAL.OIL.BRENT', 'GLOBAL.DXY', 'US.10Y'],
  },
  {
    category: 'ECONOMY',
    patterns: [/\bGDP\b/i, /inflation/i, /\bCPI\b/i, /\bWPI\b/i, /\bIIP\b/i, /\bPMI\b/i, /unemployment/i, /trade deficit/i, /\bGST\b/i, /fiscal deficit/i, /budget/i],
    indicators: ['IN.GDP.REAL.GROWTH', 'IN.CPI.HEADLINE.YOY', 'IN.IIP.YOY', 'IN.GST.COLLECTION'],
  },
  {
    category: 'CORPORATE',
    patterns: [/earnings/i, /\bQ[1-4]\b results/i, /profit/i, /revenue/i, /merger|acquisition/i, /\bcapex\b/i],
    indicators: [],
  },
];

export interface RawHeadline {
  headline: string;
  url: string;
  sourceName: string;
  publishedAt: Date;
  summary?: string;
}

export function classify(headline: string, summary?: string): { category: NewsCategory; indicators: string[] } {
  const text = `${headline} ${summary ?? ''}`;
  for (const rule of RULES) {
    if (rule.patterns.some((p) => p.test(text))) {
      return { category: rule.category, indicators: rule.indicators };
    }
  }
  return { category: 'ECONOMY', indicators: [] };
}

/** Stable identity for a story, so re-ingestion is a no-op. */
export function fingerprint(url: string, headline: string): string {
  const canonical = url.split('?')[0].replace(/\/$/, '').toLowerCase();
  return createHash('sha256').update(`${canonical}|${headline.trim().toLowerCase()}`).digest('hex').slice(0, 32);
}

export async function ingest(items: RawHeadline[]): Promise<number> {
  let written = 0;

  for (const item of items) {
    const { category, indicators } = classify(item.headline, item.summary);
    const fp = fingerprint(item.url, item.headline);

    try {
      await prisma.newsItem.upsert({
        where: { fingerprint: fp },
        create: {
          fingerprint: fp,
          headline: item.headline.trim(),
          url: item.url,
          sourceName: item.sourceName,
          category,
          publishedAt: item.publishedAt,
          summary: item.summary ?? null,
          relatedIndicators: indicators,
        },
        update: { summary: item.summary ?? undefined },
      });
      written += 1;
    } catch (err) {
      logger.warn({ err: (err as Error).message, url: item.url }, 'failed to store headline');
    }
  }

  return written;
}

interface NewsApiResponse {
  status: string;
  articles?: {
    title: string;
    url: string;
    publishedAt: string;
    description: string | null;
    source: { name: string };
  }[];
  message?: string;
}

/**
 * Pull the latest India-macro headlines.
 *
 * NewsAPI is the configured provider; without a key this is a no-op and the
 * news desk shows whatever has previously been ingested.
 */
export async function refreshNews(): Promise<{ fetched: number; stored: number }> {
  if (!features().news) return { fetched: 0, stored: 0 };

  const apiKey = env().NEWS_API_KEY!;
  const payload = await fetchJson<NewsApiResponse>('https://newsapi.org/v2/everything', {
    searchParams: {
      q: '(India AND (economy OR inflation OR RBI OR rupee OR GDP OR markets OR banks)) OR "Reserve Bank of India"',
      language: 'en',
      sortBy: 'publishedAt',
      pageSize: 60,
    },
    headers: { 'X-Api-Key': apiKey },
  });

  if (payload.status !== 'ok' || !payload.articles) {
    logger.warn({ message: payload.message }, 'news provider returned an error');
    return { fetched: 0, stored: 0 };
  }

  const items: RawHeadline[] = payload.articles.map((a) => ({
    headline: a.title,
    url: a.url,
    sourceName: a.source.name,
    publishedAt: new Date(a.publishedAt),
    summary: a.description ?? undefined,
  }));

  const stored = await ingest(items);
  return { fetched: items.length, stored };
}

export async function listNews(
  opts: { category?: NewsCategory; limit?: number; indicatorCode?: string } = {},
): Promise<NewsItemPayload[]> {
  // Headlines are ingested into the database; demo mode has no store for them.
  const { isDemoMode } = await import('@/server/data-source');
  if (isDemoMode()) return [];

  const key = `news:${opts.category ?? 'all'}:${opts.indicatorCode ?? '-'}:${opts.limit ?? 40}`;

  return cached(key, TTL.daily, async () => {
    const rows = await prisma.newsItem.findMany({
      where: {
        ...(opts.category ? { category: opts.category } : {}),
        ...(opts.indicatorCode ? { relatedIndicators: { has: opts.indicatorCode } } : {}),
      },
      orderBy: { publishedAt: 'desc' },
      take: opts.limit ?? 40,
    });

    return rows.map((r) => ({
      id: r.id,
      headline: r.headline,
      url: r.url,
      sourceName: r.sourceName,
      category: r.category,
      publishedAt: r.publishedAt.toISOString(),
      summary: r.summary,
      sentiment: r.sentiment,
      relatedIndicators: r.relatedIndicators,
    }));
  });
}
