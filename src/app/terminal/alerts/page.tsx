'use client';

import { BellRing, Loader2, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';

import { PageFrame } from '@/components/layout/shell';
import { ErrorPanel, PanelSkeleton } from '@/components/terminal/panels';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/overlays';
import { Badge, Button, Input, Panel, PanelHeader, StatusDot } from '@/components/ui/primitives';
import { useAlerts, useCatalogue, useCreateAlert, useDeleteAlert } from '@/hooks/use-terminal';
import { formatNumber, relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Alerts desk.
 *
 * Conditions are evaluated server-side after every ETL cycle, so an alert fires
 * on the data landing rather than on someone having the page open. The
 * distinction between level operators (`ABOVE`) and transition operators
 * (`CROSSES_ABOVE`) is surfaced explicitly, because getting it wrong is the
 * usual cause of alert fatigue.
 */

const OPERATORS = [
  { value: 'ABOVE', label: 'Rises above', hint: 'Fires whenever the level is breached (rate-limited).' },
  { value: 'BELOW', label: 'Falls below', hint: 'Fires whenever the level is breached (rate-limited).' },
  { value: 'CROSSES_ABOVE', label: 'Crosses above', hint: 'Fires once, on the transition through the level.' },
  { value: 'CROSSES_BELOW', label: 'Crosses below', hint: 'Fires once, on the transition through the level.' },
  { value: 'CHANGE_UP_PCT', label: 'Rises by % ', hint: 'Percentage move versus the previous observation.' },
  { value: 'CHANGE_DOWN_PCT', label: 'Falls by %', hint: 'Percentage move versus the previous observation.' },
] as const;

function AlertBuilder({ defaultIndicator }: { defaultIndicator?: string }) {
  const catalogue = useCatalogue();
  const createAlert = useCreateAlert();

  const [indicatorCode, setIndicatorCode] = React.useState(defaultIndicator ?? '');
  const [operator, setOperator] = React.useState<string>('ABOVE');
  const [threshold, setThreshold] = React.useState('');
  const [name, setName] = React.useState('');

  const indicators = catalogue.data?.indicators ?? [];
  const selected = indicators.find((i) => i.code === indicatorCode);

  const operatorLabel = OPERATORS.find((o) => o.value === operator)?.label ?? '';
  const autoName =
    selected && threshold
      ? `${selected.shortName} ${operatorLabel.toLowerCase()} ${threshold}`
      : '';

  const canSubmit = indicatorCode && threshold !== '' && Number.isFinite(Number(threshold));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    await createAlert.mutateAsync({
      indicatorCode,
      name: name.trim() || autoName || 'Custom alert',
      operator,
      threshold: Number(threshold),
    });

    setThreshold('');
    setName('');
  }

  return (
    <Panel>
      <PanelHeader title="New alert" subtitle="Evaluated after every pipeline cycle" />
      <form onSubmit={onSubmit} className="space-y-2.5 p-3">
        <div className="space-y-1">
          <label className="label-eyebrow" htmlFor="alert-indicator">
            Indicator
          </label>
          <select
            id="alert-indicator"
            value={indicatorCode}
            onChange={(e) => setIndicatorCode(e.target.value)}
            className="h-8 w-full border border-input bg-surface-sunken px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">Select a series…</option>
            {indicators.map((indicator) => (
              <option key={indicator.code} value={indicator.code}>
                {indicator.name} ({indicator.unitLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="label-eyebrow" htmlFor="alert-operator">
              Condition
            </label>
            <Select value={operator} onValueChange={setOperator}>
              <SelectTrigger id="alert-operator" className="h-8 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPERATORS.map((op) => (
                  <SelectItem key={op.value} value={op.value}>
                    {op.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="label-eyebrow" htmlFor="alert-threshold">
              Threshold {selected ? `(${selected.unitLabel})` : ''}
            </label>
            <Input
              id="alert-threshold"
              type="number"
              step="any"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="label-eyebrow" htmlFor="alert-name">
            Name
          </label>
          <Input
            id="alert-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={autoName || 'Optional — generated from the condition'}
          />
        </div>

        <p className="text-2xs leading-relaxed text-muted-foreground">
          {OPERATORS.find((o) => o.value === operator)?.hint}
        </p>

        {createAlert.isError ? (
          <p className="text-2xs text-destructive">{(createAlert.error as Error).message}</p>
        ) : null}

        <Button type="submit" className="w-full" disabled={!canSubmit || createAlert.isPending}>
          {createAlert.isPending ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Plus className="h-3 w-3" />
          )}
          Create alert
        </Button>
      </form>
    </Panel>
  );
}

export default function AlertsPage() {
  const searchParams = useSearchParams();
  const query = useAlerts();
  const deleteAlert = useDeleteAlert();

  const alerts = query.data?.alerts ?? [];
  const events = query.data?.events ?? [];

  return (
    <PageFrame
      title="Alerts"
      subtitle="Threshold monitoring across every series in the catalogue"
    >
      {query.isError ? (
        <ErrorPanel message={(query.error as Error).message} onRetry={() => query.refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            <Panel>
              <PanelHeader
                title="Active alerts"
                subtitle={`${alerts.filter((a) => a.status === 'ACTIVE').length} armed`}
              />
              {query.isLoading ? (
                <PanelSkeleton rows={4} className="border-0" />
              ) : alerts.length === 0 ? (
                <div className="flex flex-col items-center gap-2 p-10 text-center">
                  <BellRing className="h-5 w-5 text-muted-foreground" />
                  <p className="text-xs">No alerts configured.</p>
                  <p className="max-w-sm text-2xs text-muted-foreground">
                    Create one on the right, or from any indicator's detail page.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-xs">
                    <thead>
                      <tr className="border-b border-border text-2xs uppercase tracking-label text-muted-foreground">
                        <th className="px-3 py-1.5 text-left font-medium">Alert</th>
                        <th className="px-3 py-1.5 text-left font-medium">Series</th>
                        <th className="px-3 py-1.5 text-right font-medium">Threshold</th>
                        <th className="px-3 py-1.5 text-right font-medium">Latest</th>
                        <th className="px-3 py-1.5 text-right font-medium">Distance</th>
                        <th className="px-3 py-1.5 text-left font-medium">Last fired</th>
                        <th className="px-3 py-1.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {alerts.map((alert) => (
                        <tr key={alert.id} className="border-b border-border/60 last:border-b-0">
                          <td className="px-3 py-1.5">
                            <div className="flex items-center gap-1.5">
                              <StatusDot
                                status={
                                  alert.status === 'ACTIVE'
                                    ? alert.lastTriggeredAt
                                      ? 'amber'
                                      : 'green'
                                    : 'grey'
                                }
                              />
                              <span className="truncate">{alert.name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-1.5">
                            <Link
                              href={`/terminal/indicator/${encodeURIComponent(alert.indicatorCode)}`}
                              className="text-muted-foreground hover:text-foreground hover:underline"
                            >
                              {alert.indicatorCode}
                            </Link>
                          </td>
                          <td className="tnum px-3 py-1.5 text-right">
                            {formatNumber(alert.threshold, 2)}
                          </td>
                          <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                            {alert.currentValue === null ? '—' : formatNumber(alert.currentValue, 2)}
                          </td>
                          <td
                            className={cn(
                              'tnum px-3 py-1.5 text-right',
                              alert.distance === null && 'text-muted-foreground/40',
                              (alert.distance ?? 0) > 0 && 'text-pos',
                              (alert.distance ?? 0) < 0 && 'text-neg',
                            )}
                          >
                            {alert.distance === null
                              ? '—'
                              : `${alert.distance > 0 ? '+' : ''}${formatNumber(alert.distance, 2)}`}
                          </td>
                          <td className="px-3 py-1.5 text-2xs text-muted-foreground">
                            {alert.lastTriggeredAt ? relativeTime(alert.lastTriggeredAt) : 'Never'}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => deleteAlert.mutate(alert.id)}
                              className="text-muted-foreground/60 hover:text-destructive"
                              aria-label={`Delete ${alert.name}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel>
              <PanelHeader title="Trigger history" subtitle="Most recent first" />
              {events.length === 0 ? (
                <p className="px-3 py-6 text-center text-2xs text-muted-foreground">
                  Nothing has fired yet.
                </p>
              ) : (
                <div>
                  {events.map((event) => (
                    <div
                      key={event.id}
                      className="flex items-start gap-2.5 border-b border-border px-3 py-2 last:border-b-0"
                    >
                      <Badge variant="warn" className="mt-px shrink-0">
                        Fired
                      </Badge>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs text-foreground/90">{event.alertName}</div>
                        <div className="text-2xs text-muted-foreground">{event.message}</div>
                      </div>
                      <span className="shrink-0 text-2xs text-muted-foreground">
                        {relativeTime(event.triggeredAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <aside>
            <AlertBuilder defaultIndicator={searchParams.get('indicator') ?? undefined} />
          </aside>
        </div>
      )}
    </PageFrame>
  );
}
