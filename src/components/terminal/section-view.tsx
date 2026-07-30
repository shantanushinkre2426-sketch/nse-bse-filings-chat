'use client';

import { Download, LayoutGrid, LineChart as LineChartIcon, RefreshCw, Table2 } from 'lucide-react';
import * as React from 'react';

import { TimeSeriesChart, type ChartSeries } from '@/components/charts/time-series-chart';
import { PageFrame } from '@/components/layout/shell';
import { MetricCard, MetricRow } from '@/components/terminal/metric-card';
import { FEATURE_PANELS } from '@/components/terminal/feature-panels';
import { CardGridSkeleton, ErrorPanel, LastUpdated } from '@/components/terminal/panels';
import { Hint } from '@/components/ui/overlays';
import { Button, Panel, PanelHeader } from '@/components/ui/primitives';
import { useMultiSeries, usePins, useSection, useTogglePin } from '@/hooks/use-terminal';
import { formatValue, UNIT_SUFFIX } from '@/lib/format';
import { SECTION_BY_SLUG } from '@/lib/sections';
import { cn } from '@/lib/utils';
import type { IndicatorCard } from '@/types/api';

/**
 * Generic section renderer.
 *
 * Every macro module is the same shape — groups of related series, each shown
 * either as cards or as an overlaid chart — so one component drives all
 * sixteen. Per-section specialisation happens through the group definitions in
 * `src/lib/sections.ts`, not through bespoke pages.
 */

const RANGES = ['1Y', '2Y', '5Y', '10Y', 'MAX'] as const;
type Range = (typeof RANGES)[number];

type ViewMode = 'cards' | 'chart' | 'table';

/**
 * Series in a group can carry different units (a rate and an index). When they
 * do, the overlay chart rebases everything to 100 so the shapes are comparable;
 * when they share a unit it plots the levels.
 */
function chooseTransform(cards: IndicatorCard[]): { transform: string; note: string | null } {
  const units = new Set(cards.map((c) => c.meta.unit));
  if (units.size <= 1) return { transform: 'level', note: null };
  return {
    transform: 'index100',
    note: 'Mixed units — series rebased to 100 at the start of the window.',
  };
}

function GroupChart({ codes, cards, range }: { codes: string[]; cards: IndicatorCard[]; range: Range }) {
  const { transform, note } = React.useMemo(() => chooseTransform(cards), [cards]);
  const query = useMultiSeries(codes, { range, transform });

  const series: ChartSeries[] = React.useMemo(
    () =>
      (query.data ?? []).map((s) => ({
        key: s.meta.code,
        label: s.meta.shortName,
        points: s.points,
        type: 'line' as const,
      })),
    [query.data],
  );

  const unit = query.data?.[0]?.meta.unit;
  const decimals = query.data?.[0]?.meta.decimals ?? 2;

  return (
    <div>
      <TimeSeriesChart
        series={series}
        height={280}
        showLegend
        valueFormatter={(v) =>
          transform === 'index100'
            ? v.toFixed(1)
            : unit
              ? formatValue(v, unit, decimals)
              : v.toFixed(decimals)
        }
        emptyMessage={query.isLoading ? 'Loading…' : 'No observations in this window.'}
      />
      {note ? <p className="px-3 pb-2 text-2xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function GroupTable({ cards }: { cards: IndicatorCard[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-xs">
        <thead>
          <tr className="border-b border-border text-2xs uppercase tracking-label text-muted-foreground">
            <th className="px-3 py-1.5 text-left font-medium">Indicator</th>
            <th className="px-3 py-1.5 text-right font-medium">Latest</th>
            <th className="px-3 py-1.5 text-right font-medium">Previous</th>
            <th className="px-3 py-1.5 text-right font-medium">Change</th>
            <th className="px-3 py-1.5 text-right font-medium">52w low</th>
            <th className="px-3 py-1.5 text-right font-medium">52w high</th>
            <th className="px-3 py-1.5 text-right font-medium">%ile</th>
            <th className="px-3 py-1.5 text-left font-medium">Period</th>
            <th className="px-3 py-1.5 text-left font-medium">Source</th>
          </tr>
        </thead>
        <tbody>
          {cards.map((card) => (
            <tr key={card.meta.code} className="border-b border-border/60 last:border-b-0 hover:bg-surface-raised">
              <td className="px-3 py-1.5">{card.meta.name}</td>
              <td className="tnum px-3 py-1.5 text-right font-medium">{card.display.value}</td>
              <td className="tnum px-3 py-1.5 text-right text-muted-foreground">{card.display.previous}</td>
              <td
                className={cn(
                  'tnum px-3 py-1.5 text-right',
                  card.stats.direction === 'up' && 'text-pos',
                  card.stats.direction === 'down' && 'text-neg',
                )}
              >
                {card.display.change}
              </td>
              <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                {card.stats.low52 !== null
                  ? formatValue(card.stats.low52, card.meta.unit, card.meta.decimals)
                  : '—'}
              </td>
              <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                {card.stats.high52 !== null
                  ? formatValue(card.stats.high52, card.meta.unit, card.meta.decimals)
                  : '—'}
              </td>
              <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                {card.stats.percentile !== null ? `${card.stats.percentile.toFixed(0)}` : '—'}
              </td>
              <td className="px-3 py-1.5 text-muted-foreground">{card.display.period}</td>
              <td className="px-3 py-1.5 text-muted-foreground">{card.meta.source.shortName}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionView({ slug }: { slug: string }) {
  const section = SECTION_BY_SLUG.get(slug);
  const query = useSection(slug);
  const pins = usePins();
  const togglePin = useTogglePin();

  const [range, setRange] = React.useState<Range>('5Y');
  const [mode, setMode] = React.useState<ViewMode>('cards');

  const pinnedCodes = React.useMemo(
    () => new Set((pins.data?.cards ?? []).map((c) => c.meta.code)),
    [pins.data],
  );

  const cardsByCode = React.useMemo(
    () => new Map((query.data?.cards ?? []).map((c) => [c.meta.code, c])),
    [query.data],
  );

  if (!section) {
    return (
      <PageFrame title="Unknown section">
        <ErrorPanel message={`No section is registered for "${slug}".`} />
      </PageFrame>
    );
  }

  const FeaturePanel = FEATURE_PANELS[slug];
  const allCodes = section.groups.flatMap((g) => g.codes);
  const exportHref = `/api/export/csv?codes=${encodeURIComponent(allCodes.join(','))}&range=${range}`;

  return (
    <PageFrame
      title={section.title}
      subtitle={section.subtitle}
      actions={
        <>
          <LastUpdated at={query.data?.generatedAt} />

          <div className="flex items-center border border-border">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={cn(
                  'px-1.5 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                  range === r
                    ? 'bg-surface-raised text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex items-center border border-border">
            {([
              ['cards', LayoutGrid, 'Card grid'],
              ['chart', LineChartIcon, 'Overlay charts'],
              ['table', Table2, 'Data table'],
            ] as const).map(([value, Icon, label]) => (
              <Hint key={value} label={label}>
                <button
                  type="button"
                  onClick={() => setMode(value)}
                  className={cn(
                    'px-1.5 py-1 transition-colors',
                    mode === value
                      ? 'bg-surface-raised text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  aria-label={label}
                  aria-pressed={mode === value}
                >
                  <Icon className="h-3 w-3" />
                </button>
              </Hint>
            ))}
          </div>

          <Hint label="Download every series in this section as CSV">
            <Button variant="ghost" size="icon-sm" asChild>
              <a href={exportHref} download>
                <Download className="h-3 w-3" />
              </a>
            </Button>
          </Hint>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh"
          >
            <RefreshCw className={query.isFetching ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
          </Button>
        </>
      }
    >
      {query.isError ? (
        <ErrorPanel message={(query.error as Error).message} onRetry={() => query.refetch()} />
      ) : query.isLoading ? (
        <CardGridSkeleton count={8} />
      ) : (
        <div className="space-y-4">
          {FeaturePanel ? <FeaturePanel /> : null}

          {section.groups.map((group) => {
            const cards = group.codes
              .map((code) => cardsByCode.get(code))
              .filter((c): c is IndicatorCard => c !== undefined);

            if (cards.length === 0) return null;

            return (
              <section key={group.name}>
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="label-eyebrow">{group.name}</h2>
                  <span className="text-2xs text-muted-foreground">{cards.length} series</span>
                </div>

                {mode === 'cards' ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {cards.map((card, index) => (
                      <MetricCard
                        key={card.meta.code}
                        card={card}
                        index={index}
                        onPin={pins.isError ? undefined : (code) => togglePin.mutate({ code, pinned: pinnedCodes.has(code) })}
                        pinned={pinnedCodes.has(card.meta.code)}
                      />
                    ))}
                  </div>
                ) : mode === 'chart' ? (
                  <Panel>
                    <PanelHeader
                      title={group.name}
                      subtitle={cards.map((c) => c.meta.shortName).join(' · ')}
                    />
                    <GroupChart codes={group.codes} cards={cards} range={range} />
                    <div className="border-t border-border">
                      {cards.map((card) => (
                        <MetricRow key={card.meta.code} card={card} />
                      ))}
                    </div>
                  </Panel>
                ) : (
                  <Panel>
                    <GroupTable cards={cards} />
                  </Panel>
                )}
              </section>
            );
          })}
        </div>
      )}
    </PageFrame>
  );
}

export { UNIT_SUFFIX };
