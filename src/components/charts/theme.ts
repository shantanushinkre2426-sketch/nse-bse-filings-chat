'use client';

import { useEffect, useState } from 'react';

/**
 * Chart colour resolution.
 *
 * Recharts writes colours as SVG presentation attributes, which do not resolve
 * CSS custom properties. So rather than duplicating the palette, we read the
 * computed values of the design tokens at runtime and hand Recharts concrete
 * `hsl()` strings — one source of truth, and theme switches stay live.
 */

const TOKENS = [
  'series-1', 'series-2', 'series-3', 'series-4',
  'series-5', 'series-6', 'series-7', 'series-8',
  'pos', 'neg', 'flat',
  'primary', 'foreground', 'muted-foreground', 'border', 'grid',
  'surface', 'surface-raised', 'background',
  'status-green', 'status-amber', 'status-red',
] as const;

type Token = (typeof TOKENS)[number];

export type ChartTheme = Record<Token, string> & { series: string[] };

/** Values used during SSR and the first paint, matching the dark tokens. */
const FALLBACK: ChartTheme = {
  'series-1': 'hsl(36 82% 58%)',
  'series-2': 'hsl(199 72% 55%)',
  'series-3': 'hsl(152 48% 50%)',
  'series-4': 'hsl(264 58% 68%)',
  'series-5': 'hsl(8 74% 62%)',
  'series-6': 'hsl(186 52% 52%)',
  'series-7': 'hsl(48 70% 58%)',
  'series-8': 'hsl(322 48% 62%)',
  pos: 'hsl(152 58% 47%)',
  neg: 'hsl(356 76% 62%)',
  flat: 'hsl(215 14% 55%)',
  primary: 'hsl(36 82% 56%)',
  foreground: 'hsl(213 25% 91%)',
  'muted-foreground': 'hsl(215 14% 58%)',
  border: 'hsl(216 18% 15%)',
  grid: 'hsl(216 18% 14%)',
  surface: 'hsl(218 22% 7%)',
  'surface-raised': 'hsl(217 20% 10%)',
  background: 'hsl(218 24% 5%)',
  'status-green': 'hsl(152 55% 45%)',
  'status-amber': 'hsl(38 88% 56%)',
  'status-red': 'hsl(356 76% 60%)',
  series: [],
};
FALLBACK.series = [
  FALLBACK['series-1'], FALLBACK['series-2'], FALLBACK['series-3'], FALLBACK['series-4'],
  FALLBACK['series-5'], FALLBACK['series-6'], FALLBACK['series-7'], FALLBACK['series-8'],
];

function read(): ChartTheme {
  if (typeof window === 'undefined') return FALLBACK;
  const styles = getComputedStyle(document.documentElement);

  const resolved = {} as ChartTheme;
  for (const token of TOKENS) {
    const raw = styles.getPropertyValue(`--${token}`).trim();
    resolved[token] = raw ? `hsl(${raw})` : FALLBACK[token];
  }
  resolved.series = [
    resolved['series-1'], resolved['series-2'], resolved['series-3'], resolved['series-4'],
    resolved['series-5'], resolved['series-6'], resolved['series-7'], resolved['series-8'],
  ];
  return resolved;
}

/** Live chart palette; re-reads when the `data-theme` attribute changes. */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(FALLBACK);

  useEffect(() => {
    setTheme(read());

    const observer = new MutationObserver(() => setTheme(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return theme;
}

/** Alpha-adjusted variant of a resolved `hsl(...)` colour. */
export function withAlpha(colour: string, alpha: number): string {
  const match = /^hsl\(([^)]+)\)$/.exec(colour);
  return match ? `hsl(${match[1]} / ${alpha})` : colour;
}

/** Shared axis and grid props so every chart in the terminal reads the same. */
export function axisProps(theme: ChartTheme) {
  return {
    stroke: theme.border,
    tick: { fill: theme['muted-foreground'], fontSize: 10 },
    tickLine: false,
    axisLine: { stroke: theme.border },
  } as const;
}
