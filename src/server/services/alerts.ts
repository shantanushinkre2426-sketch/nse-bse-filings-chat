import type { AlertOperator } from '@prisma/client';

import { prisma } from '@/lib/db';
import { UNIT_SUFFIX, formatValue } from '@/lib/format';
import { log } from '@/lib/logger';
import type { AlertEventPayload, AlertPayload } from '@/types/api';

/**
 * Alert engine.
 *
 * Evaluated after every ETL cycle. Semantics chosen so alerts fire on
 * *transitions* rather than on states: `CROSSES_ABOVE` fires once when a series
 * moves through a level, while `ABOVE` fires whenever the level is breached but
 * is rate-limited by a cooldown. That distinction is the difference between a
 * useful alert and a pager that never stops.
 */

const logger = log('alerts');

interface Evaluation {
  triggered: boolean;
  value: number;
  previous: number | null;
  message: string;
}

function describe(
  operator: AlertOperator,
  threshold: number,
  value: number,
  previous: number | null,
  format: (v: number | null) => string,
): string {
  switch (operator) {
    case 'ABOVE':
      return `${format(value)} is above the ${format(threshold)} threshold.`;
    case 'BELOW':
      return `${format(value)} is below the ${format(threshold)} threshold.`;
    case 'CROSSES_ABOVE':
      return `Crossed above ${format(threshold)} — ${format(previous)} → ${format(value)}.`;
    case 'CROSSES_BELOW':
      return `Crossed below ${format(threshold)} — ${format(previous)} → ${format(value)}.`;
    case 'CHANGE_UP_PCT':
      return `Rose ${threshold}% or more — ${format(previous)} → ${format(value)}.`;
    case 'CHANGE_DOWN_PCT':
      return `Fell ${threshold}% or more — ${format(previous)} → ${format(value)}.`;
    case 'ANY_CHANGE':
      return `Changed from ${format(previous)} to ${format(value)}.`;
    default:
      return `${format(value)} met the alert condition.`;
  }
}

export function evaluateCondition(
  operator: AlertOperator,
  threshold: number,
  value: number,
  previous: number | null,
): boolean {
  switch (operator) {
    case 'ABOVE':
      return value > threshold;
    case 'BELOW':
      return value < threshold;
    case 'CROSSES_ABOVE':
      return previous !== null && previous <= threshold && value > threshold;
    case 'CROSSES_BELOW':
      return previous !== null && previous >= threshold && value < threshold;
    case 'CHANGE_UP_PCT':
      if (previous === null || previous === 0) return false;
      return ((value - previous) / Math.abs(previous)) * 100 >= threshold;
    case 'CHANGE_DOWN_PCT':
      if (previous === null || previous === 0) return false;
      return ((value - previous) / Math.abs(previous)) * 100 <= -threshold;
    case 'ANY_CHANGE':
      return previous !== null && value !== previous;
    default:
      return false;
  }
}

/** Latest two observations, collapsing vintages to one value per period. */
async function latestPair(
  indicatorId: string,
  lookback: number,
): Promise<{ value: number; previous: number | null } | null> {
  const rows = await prisma.observation.findMany({
    where: { indicatorId, isForecast: false },
    orderBy: [{ date: 'desc' }, { vintage: 'desc' }],
    take: (lookback + 1) * 3,
    select: { date: true, value: true },
  });
  if (rows.length === 0) return null;

  const seen = new Set<string>();
  const series: number[] = [];
  for (const row of rows) {
    const key = row.date.toISOString().slice(0, 10);
    if (seen.has(key)) continue;
    seen.add(key);
    series.push(row.value);
    if (series.length > lookback + 1) break;
  }

  return { value: series[0], previous: series[lookback] ?? null };
}

/**
 * Evaluate every active alert and record the ones that fired.
 * Returns the events created so the caller can notify.
 */
export async function evaluateAlerts(): Promise<AlertEventPayload[]> {
  const alerts = await prisma.alert.findMany({
    where: { status: 'ACTIVE' },
    include: {
      indicator: { select: { id: true, code: true, unit: true, decimals: true, shortName: true } },
    },
  });

  const created: AlertEventPayload[] = [];
  const now = Date.now();

  for (const alert of alerts) {
    const pair = await latestPair(alert.indicator.id, Math.max(1, alert.lookback));
    if (!pair) continue;

    const format = (v: number | null) =>
      formatValue(v, alert.indicator.unit, alert.indicator.decimals);

    const evaluation: Evaluation = {
      triggered: evaluateCondition(alert.operator, alert.threshold, pair.value, pair.previous),
      value: pair.value,
      previous: pair.previous,
      message: describe(alert.operator, alert.threshold, pair.value, pair.previous, format),
    };

    // Always record the observed value so the UI can show distance-to-trigger.
    if (!evaluation.triggered) {
      if (alert.lastValue !== pair.value) {
        await prisma.alert.update({ where: { id: alert.id }, data: { lastValue: pair.value } });
      }
      continue;
    }

    const cooldownMs = alert.cooldownMinutes * 60_000;
    if (alert.lastTriggeredAt && now - alert.lastTriggeredAt.getTime() < cooldownMs) continue;

    const event = await prisma.alertEvent.create({
      data: {
        alertId: alert.id,
        value: evaluation.value,
        previous: evaluation.previous,
        message: evaluation.message,
      },
      select: { id: true, triggeredAt: true },
    });

    await prisma.alert.update({
      where: { id: alert.id },
      data: { lastTriggeredAt: new Date(), lastValue: evaluation.value },
    });

    created.push({
      id: event.id,
      alertId: alert.id,
      alertName: alert.name,
      indicatorCode: alert.indicator.code,
      triggeredAt: event.triggeredAt.toISOString(),
      value: evaluation.value,
      previous: evaluation.previous,
      message: evaluation.message,
      acknowledged: false,
    });
  }

  if (created.length) logger.info({ count: created.length }, 'alerts triggered');
  return created;
}

export async function listAlerts(userId: string): Promise<AlertPayload[]> {
  const alerts = await prisma.alert.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      indicator: { select: { code: true, name: true, unit: true, decimals: true } },
    },
  });

  return alerts.map((a) => ({
    id: a.id,
    name: a.name,
    indicatorCode: a.indicator.code,
    indicatorName: a.indicator.name,
    operator: a.operator,
    threshold: a.threshold,
    lookback: a.lookback,
    status: a.status,
    lastTriggeredAt: a.lastTriggeredAt?.toISOString() ?? null,
    lastValue: a.lastValue,
    currentValue: a.lastValue,
    distance:
      a.lastValue === null ? null : Number((a.lastValue - a.threshold).toFixed(a.indicator.decimals)),
  }));
}

export async function listAlertEvents(userId: string, limit = 50): Promise<AlertEventPayload[]> {
  const events = await prisma.alertEvent.findMany({
    where: { alert: { userId } },
    orderBy: { triggeredAt: 'desc' },
    take: limit,
    include: {
      alert: { select: { id: true, name: true, indicator: { select: { code: true } } } },
    },
  });

  return events.map((e) => ({
    id: e.id,
    alertId: e.alert.id,
    alertName: e.alert.name,
    indicatorCode: e.alert.indicator.code,
    triggeredAt: e.triggeredAt.toISOString(),
    value: e.value,
    previous: e.previous,
    message: e.message,
    acknowledged: e.acknowledged,
  }));
}

export interface CreateAlertInput {
  userId: string;
  indicatorCode: string;
  name: string;
  operator: AlertOperator;
  threshold: number;
  lookback?: number;
  cooldownMinutes?: number;
}

export async function createAlert(input: CreateAlertInput): Promise<AlertPayload> {
  const indicator = await prisma.indicator.findUnique({
    where: { code: input.indicatorCode },
    select: { id: true, code: true, name: true, decimals: true },
  });
  if (!indicator) throw new Error(`Unknown indicator: ${input.indicatorCode}`);

  const alert = await prisma.alert.create({
    data: {
      userId: input.userId,
      indicatorId: indicator.id,
      name: input.name,
      operator: input.operator,
      threshold: input.threshold,
      lookback: input.lookback ?? 1,
      cooldownMinutes: input.cooldownMinutes ?? 720,
    },
  });

  return {
    id: alert.id,
    name: alert.name,
    indicatorCode: indicator.code,
    indicatorName: indicator.name,
    operator: alert.operator,
    threshold: alert.threshold,
    lookback: alert.lookback,
    status: alert.status,
    lastTriggeredAt: null,
    lastValue: null,
    currentValue: null,
    distance: null,
  };
}

export async function deleteAlert(userId: string, alertId: string): Promise<boolean> {
  const result = await prisma.alert.deleteMany({ where: { id: alertId, userId } });
  return result.count > 0;
}

export async function setAlertStatus(
  userId: string,
  alertId: string,
  status: 'ACTIVE' | 'PAUSED',
): Promise<boolean> {
  const result = await prisma.alert.updateMany({ where: { id: alertId, userId }, data: { status } });
  return result.count > 0;
}

export { UNIT_SUFFIX };
