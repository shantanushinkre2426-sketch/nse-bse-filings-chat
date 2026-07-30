import type { Metadata, Viewport } from 'next';

import { Providers } from '@/components/providers';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'India Macro Terminal',
    template: '%s · India Macro Terminal',
  },
  description:
    'Institutional macroeconomic intelligence for the Indian economy — growth, inflation, monetary policy, markets, liquidity, external and fiscal position, tracked in real time.',
  applicationName: 'India Macro Terminal',
  robots: { index: false, follow: false },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }] },
  manifest: '/site.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0d13' },
    { media: '(prefers-color-scheme: light)', color: '#f7f9fb' },
  ],
};

/**
 * The theme is applied before first paint by an inline script: without it a
 * dark-mode user sees a white flash on every navigation, which on a terminal
 * read at 07:00 is genuinely unpleasant.
 */
const THEME_BOOTSTRAP = `
(function () {
  try {
    var stored = localStorage.getItem('imt-theme');
    document.documentElement.dataset.theme = stored === 'light' ? 'light' : 'dark';
  } catch (e) {
    document.documentElement.dataset.theme = 'dark';
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-dvh bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
