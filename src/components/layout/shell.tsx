'use client';

import * as React from 'react';

import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { CommandPalette } from '@/components/terminal/command-palette';
import { TickerTape } from '@/components/terminal/ticker-tape';
import { cn } from '@/lib/utils';

/**
 * Application shell.
 *
 * Fixed chrome, one scrolling region. Sidebar state is persisted so the layout
 * an analyst chose survives a reload — a terminal that resets its own layout is
 * a terminal nobody configures.
 */
export function TerminalShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    setCollapsed(window.localStorage.getItem('imt-nav-collapsed') === 'true');
  }, []);

  const toggleCollapse = React.useCallback(() => {
    setCollapsed((prev) => {
      window.localStorage.setItem('imt-nav-collapsed', String(!prev));
      return !prev;
    });
  }, []);

  // Close the mobile drawer on Escape, matching the palette's behaviour.
  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <Topbar
        onToggleSidebar={() => setMobileOpen((prev) => !prev)}
        onToggleCollapse={toggleCollapse}
        collapsed={collapsed}
      />
      <TickerTape className="no-print" />

      <div className="flex min-h-0 flex-1">
        {/* Desktop rail */}
        <div className="hidden shrink-0 lg:block no-print">
          <Sidebar collapsed={collapsed} />
        </div>

        {/* Mobile drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden no-print">
            <button
              type="button"
              className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            />
            <div className="absolute inset-y-0 left-0 animate-fade-in">
              <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        ) : null}

        <main
          className={cn('min-w-0 flex-1 overflow-y-auto overflow-x-hidden')}
          id="terminal-main"
        >
          {children}
        </main>
      </div>

      <CommandPalette />
    </div>
  );
}

/**
 * Standard page frame: title block plus content, with consistent gutters.
 * Every section page uses this so headings never drift.
 */
export function PageFrame({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-[1800px] px-3 py-3 sm:px-4 sm:py-4', className)}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-4">
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex items-center gap-1.5 no-print">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}
