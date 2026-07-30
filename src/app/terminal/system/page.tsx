'use client';

import { Activity, CheckCircle2, CircleSlash, Loader2, XCircle } from 'lucide-react';
import * as React from 'react';

import { PageFrame } from '@/components/layout/shell';
import { ErrorPanel, PanelSkeleton } from '@/components/terminal/panels';
import { Hint } from '@/components/ui/overlays';
import { Badge, Panel, PanelHeader, StatusDot } from '@/components/ui/primitives';
import { useEtlStatus } from '@/hooks/use-terminal';
import { formatNumber, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Pipeline health.
 *
 * A terminal is only as trustworthy as its plumbing. This page shows, per
 * connector: whether it is enabled, when it last ran, what it wrote, which
 * upstream actually answered, and the error if it failed.
 */

const STATUS_META: Record<string, { tone: 'green' | 'amber' | 'red' | 'grey'; label: string }> = {
  SUCCESS: { tone: 'green', label: 'Healthy' },
  PARTIAL: { tone: 'amber', label: 'Partial' },
  RUNNING: { tone: 'amber', label: 'Running' },
  FAILED: { tone: 'red', label: 'Failed' },
  SKIPPED: { tone: 'grey', label: 'Skipped' },
};

function StatusIcon({ status }: { status: string | null }) {
  if (status === 'SUCCESS') return <CheckCircle2 className="h-3 w-3 text-status-green" />;
  if (status === 'FAILED') return <XCircle className="h-3 w-3 text-status-red" />;
  if (status === 'RUNNING') return <Loader2 className="h-3 w-3 animate-spin text-status-amber" />;
  if (status === 'PARTIAL') return <Activity className="h-3 w-3 text-status-amber" />;
  return <CircleSlash className="h-3 w-3 text-muted-foreground" />;
}

export default function SystemPage() {
  const query = useEtlStatus();
  const data = query.data;

  const summary = React.useMemo(() => {
    const connectors = data?.connectors ?? [];
    return {
      total: connectors.length,
      enabled: connectors.filter((c) => c.enabled).length,
      healthy: connectors.filter((c) => c.lastRun?.status === 'SUCCESS').length,
      failing: connectors.filter((c) => c.lastRun?.status === 'FAILED').length,
    };
  }, [data]);

  return (
    <PageFrame
      title="System"
      subtitle="Pipeline health, source coverage and catalogue statistics"
      actions={
        <span className="text-2xs text-muted-foreground">
          Auto-refreshing every 20 seconds
        </span>
      }
    >
      {query.isError ? (
        <ErrorPanel message={(query.error as Error).message} onRetry={() => query.refetch()} />
      ) : query.isLoading ? (
        <div className="space-y-3">
          <PanelSkeleton rows={3} />
          <PanelSkeleton rows={8} />
        </div>
      ) : (
        <div className="space-y-3">
          {/* Summary strip */}
          <Panel>
            <div className="grid grid-cols-2 divide-x divide-border sm:grid-cols-4 lg:grid-cols-7">
              {[
                { label: 'Connectors', value: summary.total },
                { label: 'Enabled', value: summary.enabled },
                { label: 'Healthy', value: summary.healthy },
                { label: 'Failing', value: summary.failing },
                { label: 'Indicators', value: data?.catalogue.indicators ?? 0 },
                { label: 'Observations', value: formatNumber(data?.catalogue.observations ?? 0, 0) },
                { label: 'Sources', value: data?.catalogue.sources ?? 0 },
              ].map((cell) => (
                <div key={cell.label} className="px-3 py-2.5">
                  <div className="label-eyebrow">{cell.label}</div>
                  <div className="tnum mt-0.5 text-lg font-semibold tracking-tight">{cell.value}</div>
                </div>
              ))}
            </div>
          </Panel>

          {/* Connectors */}
          <Panel>
            <PanelHeader
              title="Connectors"
              subtitle="Each series resolves through its connector's fallback chain, ending at the bundled reference dataset"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-xs">
                <thead>
                  <tr className="border-b border-border text-2xs uppercase tracking-label text-muted-foreground">
                    <th className="px-3 py-1.5 text-left font-medium">Connector</th>
                    <th className="px-3 py-1.5 text-left font-medium">Status</th>
                    <th className="px-3 py-1.5 text-left font-medium">Last run</th>
                    <th className="px-3 py-1.5 text-right font-medium">Duration</th>
                    <th className="px-3 py-1.5 text-right font-medium">Series</th>
                    <th className="px-3 py-1.5 text-right font-medium">Rows</th>
                    <th className="px-3 py-1.5 text-left font-medium">Resolved via</th>
                    <th className="px-3 py-1.5 text-right font-medium">Interval</th>
                    <th className="px-3 py-1.5 text-left font-medium">Fallbacks</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.connectors ?? []).map((connector) => {
                    const status = connector.lastRun?.status ?? null;
                    const meta = status ? STATUS_META[status] : null;

                    return (
                      <tr
                        key={connector.code}
                        className="border-b border-border/60 last:border-b-0 hover:bg-surface-raised"
                      >
                        <td className="px-3 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <StatusIcon status={status} />
                            <span className="font-medium">{connector.code}</span>
                            {connector.offlineCapable ? (
                              <Hint label="Runs without network access.">
                                <span>
                                  <Badge variant="muted" className="px-1 py-0 text-[9px]">
                                    offline
                                  </Badge>
                                </span>
                              </Hint>
                            ) : null}
                          </div>
                          <div className="truncate text-2xs text-muted-foreground">{connector.name}</div>
                        </td>
                        <td className="px-3 py-1.5">
                          {connector.enabled ? (
                            <span className="flex items-center gap-1.5">
                              <StatusDot status={meta?.tone ?? 'grey'} />
                              <span className="text-2xs">{meta?.label ?? 'Never run'}</span>
                            </span>
                          ) : (
                            <Hint
                              label={
                                connector.requiresKey
                                  ? 'Disabled: this connector needs an API key that is not configured.'
                                  : 'Disabled.'
                              }
                            >
                              <span className="text-2xs text-muted-foreground">
                                Disabled{connector.requiresKey ? ' (no key)' : ''}
                              </span>
                            </Hint>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-2xs text-muted-foreground">
                          {connector.lastRun ? relativeTime(connector.lastRun.startedAt) : '—'}
                        </td>
                        <td className="tnum px-3 py-1.5 text-right text-2xs text-muted-foreground">
                          {connector.lastRun?.durationMs !== null && connector.lastRun?.durationMs !== undefined
                            ? `${(connector.lastRun.durationMs / 1000).toFixed(1)}s`
                            : '—'}
                        </td>
                        <td className="tnum px-3 py-1.5 text-right">
                          {connector.lastRun
                            ? `${connector.lastRun.seriesSucceeded}/${connector.lastRun.seriesAttempted}`
                            : '—'}
                        </td>
                        <td className="tnum px-3 py-1.5 text-right">
                          {connector.lastRun ? formatNumber(connector.lastRun.rowsWritten, 0) : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-2xs">
                          {connector.lastRun?.resolvedVia ? (
                            <Badge
                              variant={connector.lastRun.resolvedVia === 'baseline' ? 'warn' : 'default'}
                            >
                              {connector.lastRun.resolvedVia}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="tnum px-3 py-1.5 text-right text-2xs text-muted-foreground">
                          {connector.intervalMinutes >= 60
                            ? `${Math.round(connector.intervalMinutes / 60)}h`
                            : `${connector.intervalMinutes}m`}
                        </td>
                        <td className="px-3 py-1.5 text-2xs text-muted-foreground">
                          {connector.fallbacks.length ? connector.fallbacks.join(' → ') : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Errors */}
          {(data?.connectors ?? []).some((c) => c.lastRun?.error) ? (
            <Panel>
              <PanelHeader title="Recent failures" />
              <div>
                {(data?.connectors ?? [])
                  .filter((c) => c.lastRun?.error)
                  .map((c) => (
                    <div key={c.code} className="border-b border-border px-3 py-2 last:border-b-0">
                      <div className="flex items-center gap-1.5">
                        <XCircle className="h-3 w-3 text-status-red" />
                        <span className="text-xs font-medium">{c.code}</span>
                        <span className="text-2xs text-muted-foreground">
                          {relativeTime(c.lastRun!.startedAt)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-2xs leading-relaxed text-muted-foreground">
                        {c.lastRun!.error}
                      </p>
                    </div>
                  ))}
              </div>
            </Panel>
          ) : null}

          {/* Run history */}
          <Panel>
            <PanelHeader title="Run history" subtitle="Last 40 pipeline executions" />
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-border text-2xs uppercase tracking-label text-muted-foreground">
                    <th className="px-3 py-1.5 text-left font-medium">Started</th>
                    <th className="px-3 py-1.5 text-left font-medium">Connector</th>
                    <th className="px-3 py-1.5 text-left font-medium">Status</th>
                    <th className="px-3 py-1.5 text-right font-medium">Series</th>
                    <th className="px-3 py-1.5 text-right font-medium">Rows</th>
                    <th className="px-3 py-1.5 text-right font-medium">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.history ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-2xs text-muted-foreground">
                        No runs recorded. Trigger one with{' '}
                        <span className="font-mono">npm run etl:run</span>.
                      </td>
                    </tr>
                  ) : (
                    (data?.history ?? []).map((run, i) => (
                      <tr key={`${run.connector}-${run.startedAt}-${i}`} className="border-b border-border/60 last:border-b-0">
                        <td className="px-3 py-1 text-2xs text-muted-foreground">
                          {relativeTime(run.startedAt)}
                        </td>
                        <td className="px-3 py-1">{run.connector}</td>
                        <td className="px-3 py-1">
                          <span
                            className={cn(
                              'text-2xs',
                              run.status === 'SUCCESS' && 'text-status-green',
                              run.status === 'FAILED' && 'text-status-red',
                              (run.status === 'PARTIAL' || run.status === 'RUNNING') && 'text-status-amber',
                              run.status === 'SKIPPED' && 'text-muted-foreground',
                            )}
                          >
                            {run.status}
                          </span>
                        </td>
                        <td className="tnum px-3 py-1 text-right">
                          {run.seriesSucceeded}/{run.seriesAttempted}
                        </td>
                        <td className="tnum px-3 py-1 text-right">{formatNumber(run.rowsWritten, 0)}</td>
                        <td className="tnum px-3 py-1 text-right text-muted-foreground">
                          {run.durationMs !== null ? `${(run.durationMs / 1000).toFixed(1)}s` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </PageFrame>
  );
}
