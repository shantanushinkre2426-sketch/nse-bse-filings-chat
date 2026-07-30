'use client';

import { Newspaper } from 'lucide-react';
import * as React from 'react';

import { PageFrame } from '@/components/layout/shell';
import { ErrorPanel, NewsRow, PanelSkeleton } from '@/components/terminal/panels';
import { Panel, PanelHeader } from '@/components/ui/primitives';
import { useNews } from '@/hooks/use-terminal';
import { cn } from '@/lib/utils';

/**
 * News desk.
 *
 * Six categories matching how a macro desk splits coverage. Classification is
 * keyword-based and happens at ingestion, so filtering is a cheap client-side
 * partition rather than a round trip per tab.
 */

const CATEGORIES = [
  { key: undefined, label: 'All' },
  { key: 'ECONOMY', label: 'Economy' },
  { key: 'POLICY', label: 'Policy' },
  { key: 'MARKETS', label: 'Markets' },
  { key: 'BANKING', label: 'Banking' },
  { key: 'GLOBAL', label: 'Global' },
  { key: 'CORPORATE', label: 'Corporate' },
] as const;

export default function NewsPage() {
  const [category, setCategory] = React.useState<string | undefined>(undefined);
  const query = useNews(category);

  const items = query.data?.items ?? [];

  return (
    <PageFrame
      title="News"
      subtitle="Macro headlines, classified by desk and mapped to the series they bear on"
      actions={
        <div className="flex flex-wrap items-center border border-border">
          {CATEGORIES.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => setCategory(c.key)}
              className={cn(
                'px-1.5 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                category === c.key
                  ? 'bg-surface-raised text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      }
    >
      {query.isError ? (
        <ErrorPanel message={(query.error as Error).message} onRetry={() => query.refetch()} />
      ) : query.isLoading ? (
        <PanelSkeleton rows={10} />
      ) : items.length === 0 ? (
        <Panel className="flex flex-col items-center gap-2 p-10 text-center">
          <Newspaper className="h-5 w-5 text-muted-foreground" />
          <p className="text-xs text-foreground">No stories ingested yet.</p>
          <p className="max-w-md text-2xs leading-relaxed text-muted-foreground">
            The news desk pulls from the provider configured by{' '}
            <span className="font-mono">NEWS_API_KEY</span>. Without a key the terminal runs without
            a headline feed — every other panel is unaffected.
          </p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
          <Panel>
            <PanelHeader
              title={category ? CATEGORIES.find((c) => c.key === category)?.label ?? 'News' : 'All coverage'}
              subtitle={`${items.length} stories`}
            />
            <div>
              {items.map((item) => (
                <NewsRow key={item.id} item={item} />
              ))}
            </div>
          </Panel>

          <aside>
            <Panel>
              <PanelHeader title="By desk" />
              <div>
                {CATEGORIES.filter((c) => c.key).map((c) => {
                  const count = items.filter((i) => i.category === c.key).length;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => setCategory(c.key)}
                      className="flex w-full items-center justify-between border-b border-border px-3 py-1.5 text-xs last:border-b-0 hover:bg-surface-raised"
                    >
                      <span className="text-foreground/85">{c.label}</span>
                      <span className="tnum text-2xs text-muted-foreground">{count}</span>
                    </button>
                  );
                })}
              </div>
            </Panel>
          </aside>
        </div>
      )}
    </PageFrame>
  );
}
