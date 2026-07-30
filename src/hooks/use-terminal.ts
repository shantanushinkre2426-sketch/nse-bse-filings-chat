'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';

import type {
  AlertEventPayload,
  AlertPayload,
  CalendarEvent,
  ComparisonResponse,
  DashboardPayload,
  IndicatorCard,
  NewsItemPayload,
  SectionPayload,
  SeriesResponse,
} from '@/types/api';

/**
 * Data-access hooks.
 *
 * One place that knows how to talk to the API, so refresh cadence per data
 * class (market ticks vs quarterly macro vs reference data) is declared once
 * and every panel inherits it.
 */

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new ApiError(body.detail ?? body.error ?? response.statusText, response.status);
  }
  return (await response.json()) as T;
}

/** Refetch cadence by data class, in milliseconds. */
export const CADENCE = {
  /** Market data during the session. */
  live: 30_000,
  /** Boards mixing market and macro series. */
  board: 60_000,
  /** Macro prints that move at most daily. */
  macro: 300_000,
  /** Catalogue and other reference data. */
  reference: 30 * 60_000,
} as const;

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => fetchJson<DashboardPayload>('/api/dashboard'),
    refetchInterval: CADENCE.board,
  });
}

export function useSection(slug: string) {
  return useQuery({
    queryKey: ['section', slug],
    queryFn: () => fetchJson<SectionPayload>(`/api/sections/${slug}`),
    refetchInterval: CADENCE.board,
    enabled: Boolean(slug),
  });
}

export interface SeriesOptions {
  range?: string;
  transform?: string;
  forecast?: number;
  smooth?: number;
}

export function useSeries(code: string | null, options: SeriesOptions = {}) {
  const params = new URLSearchParams();
  if (options.range) params.set('range', options.range);
  if (options.transform) params.set('transform', options.transform);
  if (options.forecast) params.set('forecast', String(options.forecast));
  if (options.smooth) params.set('smooth', String(options.smooth));

  return useQuery({
    queryKey: ['series', code, options],
    queryFn: () =>
      fetchJson<SeriesResponse>(`/api/series/${encodeURIComponent(code!)}?${params.toString()}`),
    enabled: Boolean(code),
    refetchInterval: CADENCE.macro,
  });
}

/** Several series at once — used by group charts and overlays. */
export function useMultiSeries(codes: string[], options: SeriesOptions = {}) {
  const params = new URLSearchParams();
  if (options.range) params.set('range', options.range);
  if (options.transform) params.set('transform', options.transform);

  return useQuery({
    queryKey: ['multi-series', codes, options],
    queryFn: async () => {
      const results = await Promise.all(
        codes.map((code) =>
          fetchJson<SeriesResponse>(`/api/series/${encodeURIComponent(code)}?${params.toString()}`)
            .catch(() => null),
        ),
      );
      return results.filter((r): r is SeriesResponse => r !== null);
    },
    enabled: codes.length > 0,
    refetchInterval: CADENCE.macro,
  });
}

export interface CatalogueEntry {
  code: string;
  name: string;
  shortName: string;
  category: string;
  subCategory: string | null;
  unitLabel: string;
  frequencyLabel: string;
  isKeyIndicator: boolean;
  lastObservedAt: string | null;
  sourceShortName: string;
  sourceTier: string;
}

export function useCatalogue(query?: string) {
  return useQuery({
    queryKey: ['catalogue', query ?? ''],
    queryFn: () =>
      fetchJson<{ indicators: CatalogueEntry[]; count: number }>(
        `/api/indicators?limit=400${query ? `&q=${encodeURIComponent(query)}` : ''}`,
      ),
    refetchInterval: CADENCE.reference,
    staleTime: CADENCE.reference,
  });
}

export function useCalendar(opts: { limit?: number; days?: number; includePast?: boolean } = {}) {
  const params = new URLSearchParams();
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.days) params.set('days', String(opts.days));
  if (opts.includePast) params.set('includePast', 'true');

  return useQuery({
    queryKey: ['calendar', opts],
    queryFn: () =>
      fetchJson<{ upcoming: CalendarEvent[]; recent: CalendarEvent[] }>(
        `/api/calendar?${params.toString()}`,
      ),
    refetchInterval: CADENCE.macro,
  });
}

export function useNews(category?: string) {
  return useQuery({
    queryKey: ['news', category ?? 'all'],
    queryFn: () =>
      fetchJson<{ items: NewsItemPayload[]; count: number }>(
        `/api/news?limit=60${category ? `&category=${category}` : ''}`,
      ),
    refetchInterval: CADENCE.board,
  });
}

export function useAlerts() {
  return useQuery({
    queryKey: ['alerts'],
    queryFn: () => fetchJson<{ alerts: AlertPayload[]; events: AlertEventPayload[] }>('/api/alerts'),
    refetchInterval: CADENCE.board,
  });
}

export function useCreateAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      indicatorCode: string;
      name: string;
      operator: string;
      threshold: number;
    }) => fetchJson<AlertPayload>('/api/alerts', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });
}

export function useDeleteAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fetchJson<{ id: string }>(`/api/alerts/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });
}

export function useComparison(a: string | null, b: string | null, range = '5Y', transform = 'level') {
  return useQuery({
    queryKey: ['compare', a, b, range, transform],
    queryFn: () =>
      fetchJson<ComparisonResponse>(
        `/api/compare?a=${encodeURIComponent(a!)}&b=${encodeURIComponent(b!)}&range=${range}&transform=${transform}`,
      ),
    enabled: Boolean(a && b && a !== b),
    refetchInterval: false,
  });
}

export function usePins() {
  return useQuery({
    queryKey: ['pins'],
    queryFn: () => fetchJson<{ cards: IndicatorCard[] }>('/api/me/pins'),
    refetchInterval: CADENCE.board,
    retry: false,
  });
}

export function useTogglePin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, pinned }: { code: string; pinned: boolean }) =>
      fetchJson<{ code: string }>('/api/me/pins', {
        method: pinned ? 'DELETE' : 'POST',
        body: JSON.stringify({ code }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pins'] }),
  });
}

export function useDailyBrief() {
  return useQuery({
    queryKey: ['ai', 'brief'],
    queryFn: () =>
      fetchJson<{ title: string; body: string; createdAt: string; model: string }>('/api/ai/brief'),
    refetchInterval: 30 * 60_000,
    staleTime: 15 * 60_000,
  });
}

export function useAsk() {
  return useMutation({
    mutationFn: (input: { question: string; codes?: string[] }) =>
      fetchJson<{ answer: string; model: string; deterministic: boolean }>('/api/ai/ask', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });
}

export interface EtlStatusResponse {
  connectors: {
    code: string;
    name: string;
    sourceCode: string;
    intervalMinutes: number;
    enabled: boolean;
    requiresKey: boolean;
    offlineCapable: boolean;
    fallbacks: string[];
    lastRun: {
      status: string;
      startedAt: string;
      finishedAt: string | null;
      durationMs: number | null;
      rowsWritten: number;
      seriesSucceeded: number;
      seriesAttempted: number;
      resolvedVia: string | null;
      error: string | null;
    } | null;
  }[];
  history: {
    connector: string;
    status: string;
    startedAt: string;
    durationMs: number | null;
    rowsWritten: number;
    seriesSucceeded: number;
    seriesAttempted: number;
    error: string | null;
  }[];
  catalogue: { indicators: number; observations: number; sources: number };
}

export function useEtlStatus() {
  return useQuery({
    queryKey: ['etl-status'],
    queryFn: () => fetchJson<EtlStatusResponse>('/api/etl/status'),
    refetchInterval: 20_000,
  });
}

/** Ticking clock for countdowns, shared so we mount one interval, not twenty. */
export function useNow(intervalMs = 1_000): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
