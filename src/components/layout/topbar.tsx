'use client';

import {
  Command as CommandIcon,
  LogOut,
  Maximize2,
  Menu,
  Moon,
  Presentation,
  Printer,
  Sun,
  User,
} from 'lucide-react';
import { signOut, useSession } from 'next-auth/react';
import * as React from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Hint,
} from '@/components/ui/overlays';
import { Button, StatusDot } from '@/components/ui/primitives';
import { useNow } from '@/hooks/use-terminal';
import { cn } from '@/lib/utils';

/**
 * Top chrome: identity, the live clock, display modes and the account menu.
 *
 * The clock shows IST because Indian market hours are the frame of reference,
 * with UTC alongside for anyone reading from another desk.
 */

function Clock() {
  const now = useNow(1_000);

  const ist = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const utc = now.toLocaleTimeString('en-GB', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
  });

  // NSE cash session: 09:15–15:30 IST, Monday to Friday.
  const istParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(now);

  const hour = Number(istParts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(istParts.find((p) => p.type === 'minute')?.value ?? 0);
  const weekday = istParts.find((p) => p.type === 'weekday')?.value ?? '';
  const minutes = hour * 60 + minute;
  const isWeekday = !['Sat', 'Sun'].includes(weekday);
  const marketOpen = isWeekday && minutes >= 555 && minutes <= 930;

  return (
    <div className="hidden items-center gap-2.5 md:flex">
      <Hint label={marketOpen ? 'NSE cash market is open (09:15–15:30 IST).' : 'NSE cash market is closed.'}>
        <div className="flex items-center gap-1.5">
          <StatusDot status={marketOpen ? 'green' : 'grey'} pulse={marketOpen} />
          <span className="text-2xs uppercase tracking-label text-muted-foreground">
            {marketOpen ? 'Open' : 'Closed'}
          </span>
        </div>
      </Hint>
      <span className="h-3 w-px bg-border" />
      <div className="flex items-baseline gap-1.5">
        <span className="tnum text-xs font-medium text-foreground">{ist}</span>
        <span className="text-2xs text-muted-foreground">IST</span>
        <span className="tnum text-2xs text-muted-foreground/60">{utc} UTC</span>
      </div>
    </div>
  );
}

export interface TopbarProps {
  onToggleSidebar: () => void;
  onToggleCollapse: () => void;
  collapsed: boolean;
}

export function Topbar({ onToggleSidebar, onToggleCollapse, collapsed }: TopbarProps) {
  const { data: session } = useSession();
  const [theme, setTheme] = React.useState<'dark' | 'light'>('dark');
  const [presentation, setPresentation] = React.useState(false);

  React.useEffect(() => {
    const stored = window.localStorage.getItem('imt-theme');
    const initial = stored === 'light' ? 'light' : 'dark';
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      window.localStorage.setItem('imt-theme', next);
      return next;
    });
  }, []);

  const togglePresentation = React.useCallback(() => {
    setPresentation((prev) => {
      const next = !prev;
      document.documentElement.dataset.presentation = String(next);
      return next;
    });
  }, []);

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border bg-surface px-2 no-print">
      <Button
        variant="ghost"
        size="icon-sm"
        className="lg:hidden"
        onClick={onToggleSidebar}
        aria-label="Toggle navigation"
      >
        <Menu className="h-4 w-4" />
      </Button>

      <Button
        variant="ghost"
        size="icon-sm"
        className="hidden lg:inline-flex"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
      >
        <Maximize2 className={cn('h-3.5 w-3.5 transition-transform', collapsed && 'rotate-90')} />
      </Button>

      <div className="flex items-baseline gap-2">
        <span className="text-xs font-semibold tracking-tight text-foreground">
          INDIA<span className="text-primary">MACRO</span>
        </span>
        <span className="hidden text-2xs uppercase tracking-label text-muted-foreground sm:inline">
          Terminal
        </span>
      </div>

      <div className="mx-auto" />

      <Clock />

      <div className="flex items-center gap-0.5">
        <Hint label="Search everything — ⌘K">
          <Button
            variant="outline"
            size="sm"
            className="hidden gap-1.5 text-muted-foreground sm:inline-flex"
            onClick={() =>
              window.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }),
              )
            }
          >
            <CommandIcon className="h-3 w-3" />
            <span>Search</span>
            <kbd className="ml-1 font-mono text-[9px] opacity-60">⌘K</kbd>
          </Button>
        </Hint>

        <Hint label="Presentation mode — larger type, no chrome">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={togglePresentation}
            aria-pressed={presentation}
            aria-label="Presentation mode"
          >
            <Presentation className={cn('h-3.5 w-3.5', presentation && 'text-primary')} />
          </Button>
        </Hint>

        <Hint label="Print this board">
          <Button variant="ghost" size="icon-sm" onClick={() => window.print()} aria-label="Print">
            <Printer className="h-3.5 w-3.5" />
          </Button>
        </Hint>

        <Hint label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}>
          <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </Button>
        </Hint>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Account">
              <User className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              {session?.user?.email ?? 'Not signed in'}
            </DropdownMenuLabel>
            {session?.user ? (
              <div className="px-2 pb-1 text-2xs text-muted-foreground">
                {session.user.role}
                {session.user.organisation ? ` · ${session.user.organisation}` : ''}
              </div>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => signOut({ callbackUrl: '/login' })}>
              <LogOut className="h-3 w-3" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
