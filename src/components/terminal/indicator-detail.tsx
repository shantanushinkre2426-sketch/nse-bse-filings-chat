'use client';

import { useQuery } from '@tanstack/react-query';
import { BellPlus, Download, ExternalLink, Pin, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { SeasonalityChart } from '@/components/charts/specialised';
import { TimeSeriesChart, type ChartSeries } from '@/components/charts/time-series-chart';
import { PageFrame } from '@/components/layout/shell';
import { ErrorPanel, LastUpdated, NewsRow, PanelSkeleton } from '@/components/terminal/panels';
import { Hint } from '@/components/ui/overlays';
import { Badge, Button, Delta, Panel, PanelHeader, StatusDot, TrendGlyph } from '@/components/ui/primitives';
import { usePins, useSeries, useTogglePin } from '@/hooks/use-terminal';
import { cagr, resample, rollingVolatility, seasonality, type SeriesPoint } from '@/lib/analytics';
import { formatDate, formatNumber, formatPeriod, formatValue, isRateUnit, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { NewsItemPayload } from '@/types/api';

/**
 * Indicator detail.
 *
 * The full analytical treatment of a single series: history with transforms
 * and a projection, descriptive statistics, seasonality, revision history,
 * provenance, and the news that bears on it.
 */

const RANGES = ['1Y', '2Y', '5Y', '10Y', 'MAX'] as const;
const TRANSFORMS = [
  { key: 'level', label: 'Level' },
  { key: 'yoy', label: 'YoY %' },
  { key: 'mom', label: 'Period %' },
  { key: 'index100', label: 'Index=100' },
  { key: 'diff', label: 'Change' },
] as const;

type Range = (typeof RANGES)[number];
type TransformKey = (typeof TRANSFORMS)[number]['key'];

/** Tolerance bands worth drawing on specific series. */
const REFERENCE_BANDS: Record<string, { from: number; to: number; label: string }> = {
  'IN.CPI.HEADLINE.YOY': { from: 2, to: 6, label: 'RBI tolerance band' },
  'IN.CPI.CORE.YOY': { from: 2, to: 6, label: 'RBI tolerance band' },
  'IN.PMI.MANUFACTURING': { from: 50, to: 50, label: '' },
};

const REFERENCE_LINES: Record<string, { value: number; label: string }[]> = {
  'IN.CPI.HEADLINE.YOY': [{ value: 4, label: 'Target 4%' }],
  'IN.PMI.MANUFACTURING': [{ value: 50, label: 'Expansion / contraction' }],
  'IN.PMI.SERVICES': [{ value: 50, label: 'Expansion / contraction' }],
  'GLOBAL.PMI.MANUFACTURING': [{ value: 50, label: 'Expansion / contraction' }],
  'IN.FII.NET': [{ value: 0, label: '' }],
  'IN.DII.NET': [{ value: 0, label: '' }],
  'IN.TRADE.BALANCE': [{ value: 0, label: '' }],
  'IN.CURVE.10Y2Y': [{ value: 0, label: 'Inversion' }],
};

interface VintageResponse {
  periods: {
    date: string;
    prints: { vintage: string; value: number }[];
    revised: boolean;
    revision: number | null;
  }[];
  revisedCount: number;
}

function StatCell({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: 'pos' | 'neg' | 'default';
}) {
  const content = (
    <div className="border-b border-r border-border px-3 py-2 last:border-r-0">
      <div className="label-eyebrow">{label}</div>
      <div
        className={cn(
          'tnum mt-0.5 text-sm font-medium',
          tone === 'pos' && 'text-pos',
          tone === 'neg' && 'text-neg',
        )}
      >
        {value}
      </div>
    </div>
  );
  return hint ? <Hint label={hint}>{content}</Hint> : content;
}

export function IndicatorDetail({ code }: { code: string }) {
  const [range, setRange] = React.useState<Range>('5Y');
  const [transform, setTransform] = React.useState<TransformKey>('level');
  const [showForecast, setShowForecast] = React.useState(false);
  const [smooth, setSmooth] = React.useState(0);

  const series = useSeries(code, {
    range,
    transform,
    forecast: showForecast ? 8 : 0,
    smooth,
  });

  const pins = usePins();
  const togglePin = useTogglePin();
  const pinned = (pins.data?.cards ?? []).some((c) => c.meta.code === code);

  const vintages = useQuery({
    queryKey: ['vintages', code],
    queryFn: async () => {
      const response = await fetch(`/api/series/${encodeURIComponent(code)}/vintages`);
      if (!response.ok) throw new Error('Revision history unavailable');
      return (await response.json()) as VintageResponse;
    },
    staleTime: 10 * 60_000,
  });

  const news = useQuery({
    queryKey: ['news', 'indicator', code],
    queryFn: async () => {
      const response = await fetch(`/api/news?indicator=${encodeURIComponent(code)}&limit=8`);
      if (!response.ok) throw new Error('News unavailable');
      return (await response.json()) as { items: NewsItemPayload[] };
    },
    staleTime: 5 * 60_000,
  });

  const meta = series.data?.meta;
  const stats = series.data?.stats;
  const points = React.useMemo<SeriesPoint[]>(() => series.data?.points ?? [], [series.data]);

  const derived = React.useMemo(() => {
    if (!meta || points.length < 4) return null;

    // A series that is already a rate needs different statistics: compound
    // growth and log-return volatility are undefined for it, and its
    // seasonality is an additive deviation in percentage points rather than a
    // multiplicative factor.
    const rate = isRateUnit(meta.unit) || transform !== 'level';
    const mode = rate ? ('additive' as const) : ('multiplicative' as const);

    const seasonal =
      meta.frequency === 'QUARTERLY'
        ? seasonality(points, 'QUARTERLY', mode)
        : ['MONTHLY', 'DAILY', 'WEEKLY', 'FORTNIGHTLY'].includes(meta.frequency)
          ? seasonality(resample(points, 'MONTHLY'), 'MONTHLY', mode)
          : [];

    if (rate) {
      return { rate, cagr: null, volatility: null, seasonal, seasonalMode: mode };
    }

    const vol = rollingVolatility(points, Math.min(12, Math.floor(points.length / 3)), meta.frequency);
    return {
      rate,
      cagr: cagr(points),
      volatility: vol.length ? vol[vol.length - 1].value : null,
      seasonal,
      seasonalMode: mode,
    };
  }, [points, meta, transform]);

  if (series.isError) {
    return (
      <PageFrame title={code}>
        <ErrorPanel message={(series.error as Error).message} onRetry={() => series.refetch()} />
      </PageFrame>
    );
  }

  const chartSeries: ChartSeries[] = points.length
    ? [{ key: code, label: meta?.shortName ?? code, points, type: 'area' }]
    : [];

  const unitFormatter = (value: number) =>
    transform === 'level' && meta
      ? formatValue(value, meta.unit, meta.decimals)
      : `${formatNumber(value, 2)}${transform === 'yoy' || transform === 'mom' ? '%' : ''}`;

  return (
    <PageFrame
      title={meta?.name ?? code}
      subtitle={
        meta
          ? `${meta.unitLabel} · ${meta.frequencyLabel} · ${meta.source.name}`
          : 'Loading series metadata…'
      }
      actions={
        <>
          <LastUpdated at={meta?.lastObservedAt} />
          <Hint label={pinned ? 'Remove from your rail' : 'Pin to your rail'}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => togglePin.mutate({ code, pinned })}
              disabled={pins.isError}
              aria-label="Pin"
            >
              <Pin className={cn('h-3 w-3', pinned && 'fill-current text-primary')} />
            </Button>
          </Hint>
          <Hint label="Create an alert on this series">
            <Button variant="ghost" size="icon-sm" asChild>
              <Link href={`/terminal/alerts?indicator=${encodeURIComponent(code)}`}>
                <BellPlus className="h-3 w-3" />
              </Link>
            </Button>
          </Hint>
          <Hint label="Download this series as CSV, with provenance">
            <Button variant="ghost" size="icon-sm" asChild>
              <a
                href={`/api/export/csv?codes=${encodeURIComponent(code)}&range=${range}&transform=${transform}`}
                download
              >
                <Download className="h-3 w-3" />
              </a>
            </Button>
          </Hint>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => series.refetch()}
            disabled={series.isFetching}
            aria-label="Refresh"
          >
            <RefreshCw className={series.isFetching ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-3">
          {/* Headline value */}
          <Panel>
            <div className="flex flex-wrap items-end justify-between gap-4 p-3">
              <div>
                <div className="flex items-center gap-2">
                  {meta ? <StatusDot status={stats?.latest === null ? 'grey' : 'green'} /> : null}
                  <span className="label-eyebrow">
                    {stats?.latestDate && meta
                      ? formatPeriod(stats.latestDate, meta.frequency)
                      : 'Latest'}
                  </span>
                  {meta?.isReferenceData ? (
                    <Hint label="This series is showing bundled reference data — a live source has not yet answered for it.">
                      <span>
                        <Badge variant="warn">Reference</Badge>
                      </span>
                    </Hint>
                  ) : null}
                </div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="tnum text-3xl font-semibold tracking-tight">
                    {meta && stats ? formatValue(stats.latest, meta.unit, meta.decimals) : '—'}
                  </span>
                  <Delta
                    value={stats?.change}
                    invert={meta?.polarity === 'LOWER_IS_BETTER'}
                    className="flex items-center gap-1 text-sm"
                  >
                    <TrendGlyph direction={stats?.direction ?? 'flat'} />
                    {stats && meta ? formatNumber(stats.change, meta.decimals) : '—'}
                    {stats?.changePercent !== null && stats?.changePercent !== undefined ? (
                      <span className="text-muted-foreground">
                        ({stats.changePercent > 0 ? '+' : ''}
                        {stats.changePercent.toFixed(2)}%)
                      </span>
                    ) : null}
                  </Delta>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center border border-border">
                  {TRANSFORMS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTransform(t.key)}
                      className={cn(
                        'px-1.5 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                        transform === t.key
                          ? 'bg-surface-raised text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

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

                <Hint label="Append a damped-trend projection with a 95% interval. A baseline, not a house forecast.">
                  <button
                    type="button"
                    onClick={() => setShowForecast((prev) => !prev)}
                    className={cn(
                      'border border-border px-1.5 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                      showForecast
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Projection
                  </button>
                </Hint>

                <Hint label="Rolling mean over 3 periods, to strip high-frequency noise.">
                  <button
                    type="button"
                    onClick={() => setSmooth((prev) => (prev === 0 ? 3 : 0))}
                    className={cn(
                      'border border-border px-1.5 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                      smooth > 0
                        ? 'bg-surface-raised text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Smooth
                  </button>
                </Hint>
              </div>
            </div>

            <div className="border-t border-border px-1 pb-1 pt-2">
              <TimeSeriesChart
                series={chartSeries}
                height={340}
                valueFormatter={unitFormatter}
                forecast={
                  showForecast && series.data?.forecast
                    ? { points: series.data.forecast, label: 'Baseline projection' }
                    : undefined
                }
                referenceLines={transform === 'level' ? (REFERENCE_LINES[code] ?? []) : []}
                referenceBand={
                  transform === 'level' && REFERENCE_BANDS[code]?.label
                    ? REFERENCE_BANDS[code]
                    : undefined
                }
                emptyMessage={series.isLoading ? 'Loading…' : 'No observations in this window.'}
              />
            </div>
          </Panel>

          {/* Statistics */}
          <Panel>
            <PanelHeader title="Statistics" subtitle={`Computed over the ${range} window`} />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              <StatCell
                label="Mean"
                value={stats && meta ? formatValue(stats.mean, meta.unit, meta.decimals) : '—'}
              />
              <StatCell
                label="Std deviation"
                value={stats ? formatNumber(stats.stdev, 2) : '—'}
                hint="Dispersion of the series within the selected window."
              />
              <StatCell
                label="Percentile"
                value={stats?.percentile !== null && stats?.percentile !== undefined ? `${stats.percentile.toFixed(0)}th` : '—'}
                hint="Where the latest reading sits within the full history shown."
              />
              <StatCell
                label="Z-score"
                value={stats?.zScore !== null && stats?.zScore !== undefined ? stats.zScore.toFixed(2) : '—'}
                hint="Standard deviations from the mean of the window."
              />
              <StatCell
                label="52w high"
                value={stats && meta ? formatValue(stats.high52, meta.unit, meta.decimals) : '—'}
              />
              <StatCell
                label="52w low"
                value={stats && meta ? formatValue(stats.low52, meta.unit, meta.decimals) : '—'}
              />
              <StatCell
                label={derived?.rate ? 'YoY change (pp)' : 'YoY change'}
                value={
                  derived?.rate
                    ? stats?.yoyChange !== null && stats?.yoyChange !== undefined
                      ? `${stats.yoyChange > 0 ? '+' : ''}${stats.yoyChange.toFixed(2)}`
                      : '—'
                    : stats?.yoyPercent !== null && stats?.yoyPercent !== undefined
                      ? `${stats.yoyPercent > 0 ? '+' : ''}${stats.yoyPercent.toFixed(2)}%`
                      : '—'
                }
                hint={
                  derived?.rate
                    ? 'Change versus a year earlier, in percentage points. A percentage change of a rate is not a meaningful statistic.'
                    : 'Percentage change versus a year earlier.'
                }
                tone={
                  (derived?.rate ? stats?.yoyChange : stats?.yoyPercent) === null ||
                  (derived?.rate ? stats?.yoyChange : stats?.yoyPercent) === undefined
                    ? 'default'
                    : (derived?.rate ? stats!.yoyChange! : stats!.yoyPercent!) >= 0
                      ? 'pos'
                      : 'neg'
                }
              />
              <StatCell
                label="CAGR"
                value={
                  derived?.rate
                    ? 'n/a'
                    : derived && derived.cagr !== null && Number.isFinite(derived.cagr)
                      ? `${derived.cagr.toFixed(2)}%`
                      : '—'
                }
                hint={
                  derived?.rate
                    ? 'Not applicable: compound growth is undefined for a series that is already a rate.'
                    : 'Compound annual growth between the endpoints of the window.'
                }
              />
              <StatCell
                label="Annualised vol"
                value={
                  derived?.rate
                    ? 'n/a'
                    : derived?.volatility !== null && derived?.volatility !== undefined
                      ? `${derived.volatility.toFixed(1)}%`
                      : '—'
                }
                hint={
                  derived?.rate
                    ? 'Not applicable: log-return volatility is undefined for a rate series.'
                    : 'Rolling standard deviation of log changes, annualised.'
                }
              />
              <StatCell label="Observations" value={stats?.observations ?? '—'} />
              <StatCell
                label="Frequency"
                value={<span className="text-xs">{meta?.frequencyLabel ?? '—'}</span>}
              />
              <StatCell
                label="Next expected"
                value={
                  <span className="text-xs">
                    {meta?.nextReleaseAt ? formatDate(meta.nextReleaseAt) : '—'}
                  </span>
                }
                hint="Derived from the publication cadence and the source's typical lag."
              />
            </div>
          </Panel>

          {/* Seasonality */}
          {derived && derived.seasonal.length > 0 ? (
            <Panel>
              <PanelHeader
                title="Seasonality"
                subtitle={
                  derived.seasonalMode === 'additive'
                    ? 'Average deviation from the centred annual moving average, in the series’ own units'
                    : 'Average percentage deviation from the centred annual moving average'
                }
              />
              <div className="p-1">
                <SeasonalityChart factors={derived.seasonal} unitSuffix={derived.seasonalMode === 'additive' ? '' : '%'} />
              </div>
            </Panel>
          ) : null}

          {/* Revisions */}
          <Panel>
            <PanelHeader
              title="Revision history"
              subtitle={
                vintages.data
                  ? `${vintages.data.revisedCount} of ${vintages.data.periods.length} periods restated`
                  : 'Vintages held for this series'
              }
            />
            {vintages.isLoading ? (
              <div className="p-3">
                <PanelSkeleton rows={3} className="border-0 bg-transparent p-0" />
              </div>
            ) : (vintages.data?.periods.length ?? 0) === 0 ? (
              <p className="px-3 py-5 text-center text-2xs text-muted-foreground">
                No revision history recorded yet.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="border-b border-border text-2xs uppercase tracking-label text-muted-foreground">
                      <th className="px-3 py-1.5 text-left font-medium">Period</th>
                      <th className="px-3 py-1.5 text-right font-medium">First print</th>
                      <th className="px-3 py-1.5 text-right font-medium">Latest</th>
                      <th className="px-3 py-1.5 text-right font-medium">Revision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(vintages.data?.periods ?? []).slice(0, 40).map((period) => (
                      <tr key={period.date} className="border-b border-border/60 last:border-b-0">
                        <td className="px-3 py-1 text-muted-foreground">
                          {meta ? formatPeriod(period.date, meta.frequency) : period.date}
                        </td>
                        <td className="tnum px-3 py-1 text-right text-muted-foreground">
                          {formatNumber(period.prints[0]?.value, meta?.decimals ?? 2)}
                        </td>
                        <td className="tnum px-3 py-1 text-right">
                          {formatNumber(period.prints[period.prints.length - 1]?.value, meta?.decimals ?? 2)}
                        </td>
                        <td
                          className={cn(
                            'tnum px-3 py-1 text-right',
                            period.revision === null && 'text-muted-foreground/40',
                            (period.revision ?? 0) > 0 && 'text-pos',
                            (period.revision ?? 0) < 0 && 'text-neg',
                          )}
                        >
                          {period.revision === null
                            ? '—'
                            : `${period.revision > 0 ? '+' : ''}${formatNumber(period.revision, meta?.decimals ?? 2)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        {/* Right rail */}
        <aside className="space-y-3">
          <Panel>
            <PanelHeader title="About this series" />
            <div className="space-y-2.5 p-3 text-2xs leading-relaxed text-muted-foreground">
              {meta?.description ? <p className="text-foreground/80">{meta.description}</p> : null}
              {meta?.methodology ? (
                <p>
                  <span className="label-eyebrow block pb-0.5">Methodology</span>
                  {meta.methodology}
                </p>
              ) : null}
              {!meta?.description && !meta?.methodology ? (
                <p>No description recorded for this series.</p>
              ) : null}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Provenance" />
            <dl className="text-2xs">
              {[
                ['Code', <span key="c" className="font-mono">{code}</span>],
                ['Source', meta?.source.name ?? '—'],
                ['Tier', meta?.source.tier ?? '—'],
                ['Frequency', meta?.frequencyLabel ?? '—'],
                ['Unit', meta?.unitLabel ?? '—'],
                ['Last observation', meta?.lastObservedAt ? formatDate(meta.lastObservedAt) : '—'],
                ['Last refreshed', meta?.lastRefreshedAt ? relativeTime(meta.lastRefreshedAt) : '—'],
                ['Next expected', meta?.nextReleaseAt ? formatDate(meta.nextReleaseAt) : '—'],
                ['Licence', meta?.source.licence ?? 'See source'],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="flex items-start justify-between gap-3 border-b border-border px-3 py-1.5 last:border-b-0"
                >
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 truncate text-right text-foreground/85">{value}</dd>
                </div>
              ))}
            </dl>
            {meta?.source.homepage && meta.source.homepage !== '/' ? (
              <div className="border-t border-border p-2">
                <a
                  href={meta.source.datasetUrl ?? meta.source.homepage}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-1 text-2xs text-muted-foreground hover:text-foreground"
                >
                  <ExternalLink className="h-2.5 w-2.5" />
                  Open the source
                </a>
              </div>
            ) : null}
          </Panel>

          <Panel>
            <PanelHeader
              title="Related news"
              actions={
                <Link href="/terminal/news" className="text-2xs text-muted-foreground hover:text-foreground">
                  All
                </Link>
              }
            />
            {(news.data?.items.length ?? 0) === 0 ? (
              <p className="px-3 py-5 text-center text-2xs text-muted-foreground">
                No stories tagged to this series.
              </p>
            ) : (
              <div>
                {(news.data?.items ?? []).map((item) => (
                  <NewsRow key={item.id} item={item} />
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Compare" />
            <div className="p-3">
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href={`/terminal/analytics?a=${encodeURIComponent(code)}`}>
                  Open in analytics
                </Link>
              </Button>
              <p className="mt-2 text-2xs leading-relaxed text-muted-foreground">
                Overlay this series against another, fit a regression and scan the lead–lag profile.
              </p>
            </div>
          </Panel>
        </aside>
      </div>
    </PageFrame>
  );
}
