'use client';

import { Download, Loader2, Send, Sigma } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';

import { LeadLagChart, RegressionScatter } from '@/components/charts/specialised';
import { TimeSeriesChart, type ChartSeries } from '@/components/charts/time-series-chart';
import { PageFrame } from '@/components/layout/shell';
import { Markdown } from '@/components/terminal/markdown';
import { ErrorPanel } from '@/components/terminal/panels';
import { Hint } from '@/components/ui/overlays';
import { Button, Input, Panel, PanelHeader } from '@/components/ui/primitives';
import { useAsk, useCatalogue, useComparison } from '@/hooks/use-terminal';
import { alignAcrossFrequencies } from '@/lib/analytics';
import { cn } from '@/lib/utils';

/**
 * Analytics workbench.
 *
 * Two tools that a card grid cannot provide: a bivariate comparison
 * (overlay, correlation, OLS fit, lead–lag scan) and a natural-language query
 * against the terminal's own data.
 */

const RANGES = ['1Y', '2Y', '5Y', '10Y', 'MAX'] as const;
const TRANSFORMS = [
  { key: 'level', label: 'Level' },
  { key: 'yoy', label: 'YoY %' },
  { key: 'index100', label: 'Index=100' },
] as const;

const SUGGESTED_QUESTIONS = [
  'Summarise today’s macro environment.',
  'Why did inflation move in the latest print?',
  'What changed since the last MPC meeting?',
  'Explain the current risks to the rupee.',
  'How do financial conditions compare with a year ago?',
];

function IndicatorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
}) {
  const catalogue = useCatalogue();
  const indicators = catalogue.data?.indicators ?? [];

  return (
    <div className="space-y-1">
      <label className="label-eyebrow">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full border border-input bg-surface-sunken px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <option value="">Select a series…</option>
        {indicators.map((indicator) => (
          <option key={indicator.code} value={indicator.code}>
            {indicator.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function ComparisonWorkbench({ initialA }: { initialA?: string }) {
  const [codeA, setCodeA] = React.useState(initialA ?? 'IN.CPI.HEADLINE.YOY');
  const [codeB, setCodeB] = React.useState('IN.GSEC.10Y');
  const [range, setRange] = React.useState<(typeof RANGES)[number]>('5Y');
  const [transform, setTransform] = React.useState<(typeof TRANSFORMS)[number]['key']>('level');

  const comparison = useComparison(codeA, codeB, range, transform);
  const data = comparison.data;

  const overlay: ChartSeries[] = React.useMemo(() => {
    if (!data) return [];
    return [
      { key: 'a', label: data.a.shortName, points: data.a.points, type: 'line' },
      { key: 'b', label: data.b.shortName, points: data.b.points, type: 'line' },
    ];
  }, [data]);

  const scatter = React.useMemo(() => {
    if (!data) return [];
    // Resample to the coarser frequency so the scatter reflects every
    // comparable observation, not just the dates that happen to coincide.
    return alignAcrossFrequencies(
      data.a.points,
      data.a.frequency,
      data.b.points,
      data.b.frequency,
    ).map((row) => ({
      x: row.a,
      y: row.b,
      date: row.date,
    }));
  }, [data]);

  const mixedUnits = data ? data.a.unitLabel !== data.b.unitLabel : false;

  return (
    <div className="space-y-3">
      <Panel>
        <PanelHeader
          title="Compare two series"
          subtitle="Overlay, correlation, least-squares fit and a lead–lag scan"
          actions={
            codeA && codeB ? (
              <Hint label="Export both series, joined on date">
                <Button variant="ghost" size="icon-sm" asChild>
                  <a
                    href={`/api/export/csv?codes=${encodeURIComponent(`${codeA},${codeB}`)}&range=${range}&transform=${transform}`}
                    download
                  >
                    <Download className="h-3 w-3" />
                  </a>
                </Button>
              </Hint>
            ) : null
          }
        />

        <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <IndicatorPicker label="Series A" value={codeA} onChange={setCodeA} />
          <IndicatorPicker label="Series B" value={codeB} onChange={setCodeB} />

          <div className="space-y-1">
            <span className="label-eyebrow">Window</span>
            <div className="flex items-center border border-border">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={cn(
                    'flex-1 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                    range === r
                      ? 'bg-surface-raised text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="label-eyebrow">Transform</span>
            <div className="flex items-center border border-border">
              {TRANSFORMS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTransform(t.key)}
                  className={cn(
                    'flex-1 py-1 text-2xs font-medium uppercase tracking-label transition-colors',
                    transform === t.key
                      ? 'bg-surface-raised text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {comparison.isError ? (
          <div className="p-3">
            <ErrorPanel message={(comparison.error as Error).message} />
          </div>
        ) : (
          <>
            <div className="border-t border-border px-1 pb-1 pt-2">
              <TimeSeriesChart
                series={overlay}
                height={300}
                showLegend
                emptyMessage={
                  comparison.isLoading
                    ? 'Loading…'
                    : 'Pick two different series to compare.'
                }
              />
            </div>
            {mixedUnits && transform === 'level' ? (
              <p className="px-3 pb-2 text-2xs text-muted-foreground">
                These series carry different units ({data?.a.unitLabel} vs {data?.b.unitLabel}) —
                switch to Index=100 to compare shapes rather than levels.
              </p>
            ) : null}
          </>
        )}
      </Panel>

      {data ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Relationship"
              subtitle={`${data.b.shortName} regressed on ${data.a.shortName}`}
            />
            <div className="grid grid-cols-2 border-b border-border sm:grid-cols-4">
              {[
                {
                  label: 'Correlation',
                  value: data.correlation === null ? '—' : data.correlation.toFixed(3),
                  hint: 'Pearson correlation over the overlapping observations.',
                },
                {
                  label: 'R²',
                  value: data.regression ? data.regression.r2.toFixed(3) : '—',
                  hint: 'Share of the variance in B explained by A.',
                },
                {
                  label: 'Slope',
                  value: data.regression ? data.regression.slope.toFixed(4) : '—',
                  hint: 'Change in B for a one-unit change in A.',
                },
                {
                  label: 't-stat',
                  value: data.regression ? data.regression.tStat.toFixed(2) : '—',
                  hint: 'Above roughly |2| the slope is significant at the 5% level.',
                },
              ].map((cell) => (
                <Hint key={cell.label} label={cell.hint}>
                  <div className="border-r border-border px-3 py-2 last:border-r-0">
                    <div className="label-eyebrow">{cell.label}</div>
                    <div className="tnum mt-0.5 text-sm font-medium">{cell.value}</div>
                  </div>
                </Hint>
              ))}
            </div>
            <div className="p-1">
              <RegressionScatter
                points={scatter}
                regression={data.regression}
                xLabel={data.a.shortName}
                yLabel={data.b.shortName}
              />
            </div>
            <p className="border-t border-border px-3 py-2 text-2xs leading-relaxed text-muted-foreground">
              {data.regression && data.regression.n > 0
                ? `Fitted on ${data.regression.n} overlapping observations. Correlation is not causation — a strong fit between two trending macro series often reflects a common trend rather than a mechanism.`
                : 'Not enough overlapping observations to fit a relationship.'}
            </p>
          </Panel>

          <Panel>
            <PanelHeader
              title="Lead–lag profile"
              subtitle="Correlation at each displacement, to see which series moves first"
            />
            <div className="p-1">
              <LeadLagChart data={data.leadLag} />
            </div>
            <p className="border-t border-border px-3 py-2 text-2xs leading-relaxed text-muted-foreground">
              {data.bestLag
                ? data.bestLag.lag === 0
                  ? `Strongest at zero lag (${data.bestLag.correlation.toFixed(3)}) — these move together contemporaneously.`
                  : data.bestLag.lag > 0
                    ? `Strongest with ${data.a.shortName} leading by ${data.bestLag.lag} period(s), correlation ${data.bestLag.correlation.toFixed(3)}.`
                    : `Strongest with ${data.b.shortName} leading by ${Math.abs(data.bestLag.lag)} period(s), correlation ${data.bestLag.correlation.toFixed(3)}.`
                : 'Lead–lag profile unavailable for this pair.'}
            </p>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

function AskPanel() {
  const ask = useAsk();
  const [question, setQuestion] = React.useState('');

  function submit(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;
    ask.mutate({ question: trimmed });
  }

  return (
    <Panel>
      <PanelHeader
        title="Ask the terminal"
        subtitle="Answered strictly from the data on this deployment"
        actions={<Sigma className="h-3 w-3 text-primary" />}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
        className="flex items-center gap-1.5 border-b border-border p-2"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Why did inflation increase?"
          className="flex-1"
        />
        <Button type="submit" size="icon-sm" disabled={ask.isPending || question.trim().length < 3}>
          {ask.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
        </Button>
      </form>

      <div className="flex flex-wrap gap-1 border-b border-border p-2">
        {SUGGESTED_QUESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => {
              setQuestion(suggestion);
              submit(suggestion);
            }}
            className="border border-border px-1.5 py-0.5 text-2xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <div className="max-h-[520px] overflow-y-auto p-3">
        {ask.isPending ? (
          <div className="space-y-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-2 bg-muted/50" style={{ width: `${65 + (i % 4) * 9}%` }} />
            ))}
          </div>
        ) : ask.isError ? (
          <p className="text-2xs text-destructive">{(ask.error as Error).message}</p>
        ) : ask.data ? (
          <>
            <Markdown content={ask.data.answer} />
            <p className="mt-3 border-t border-border pt-2 text-2xs text-muted-foreground">
              {ask.data.deterministic
                ? 'Produced without a language model — rules-based summary of the terminal’s own data.'
                : `Generated by ${ask.data.model}, grounded on the terminal’s current readings.`}
            </p>
          </>
        ) : (
          <p className="py-6 text-center text-2xs text-muted-foreground">
            Ask a question about the current macro state, or pick one of the suggestions above.
          </p>
        )}
      </div>
    </Panel>
  );
}

function AnalyticsContent() {
  const searchParams = useSearchParams();

  return (
    <PageFrame
      title="Analytics"
      subtitle="Compare series, fit relationships, and interrogate the data directly"
    >
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <ComparisonWorkbench initialA={searchParams.get('a') ?? undefined} />
        <aside>
          <AskPanel />
        </aside>
      </div>
    </PageFrame>
  );
}

export default function AnalyticsPage() {
  return (
    <React.Suspense fallback={<div className="p-4 text-2xs text-muted-foreground">Loading…</div>}>
      <AnalyticsContent />
    </React.Suspense>
  );
}
