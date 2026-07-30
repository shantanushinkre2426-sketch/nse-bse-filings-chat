'use client';

import { Command } from 'cmdk';
import { ArrowRight, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/overlays';
import { useCatalogue } from '@/hooks/use-terminal';
import { SECTIONS, UTILITY_ROUTES } from '@/lib/sections';
import { cn } from '@/lib/utils';

/**
 * Global command palette (⌘K / Ctrl-K).
 *
 * A terminal is navigated by typing, not clicking. This searches the full
 * indicator catalogue, every section and the tool routes in one list, and the
 * number keys jump straight to a section when no input has focus.
 */

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');

  const { data } = useCatalogue(query.length >= 2 ? query : undefined);
  const indicators = data?.indicators ?? [];

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable === true;

      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((prev) => !prev);
        return;
      }

      if (event.key === '/' && !typing && !open) {
        event.preventDefault();
        setOpen(true);
        return;
      }

      // Digit shortcuts jump between sections when nothing has focus.
      if (!typing && !open && /^[1-9]$/.test(event.key)) {
        const section = SECTIONS.find((s) => s.shortcut === event.key);
        if (section) {
          event.preventDefault();
          router.push(section.slug ? `/terminal/${section.slug}` : '/terminal');
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, router]);

  const go = React.useCallback(
    (href: string) => {
      setOpen(false);
      setQuery('');
      router.push(href);
    },
    [router],
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-[18%] max-w-xl translate-y-0 p-0" hideClose>
        <DialogTitle className="sr-only">Search the terminal</DialogTitle>
        <DialogDescription className="sr-only">
          Search indicators, sections and tools.
        </DialogDescription>

        <Command shouldFilter={false} className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Search indicators, sections, tools…"
              className="h-11 w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/70"
            />
            <kbd className="hidden shrink-0 border border-border px-1 font-mono text-[9px] text-muted-foreground sm:block">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[52vh] overflow-y-auto p-1">
            <Command.Empty className="py-8 text-center text-2xs text-muted-foreground">
              Nothing matches “{query}”.
            </Command.Empty>

            {indicators.length > 0 ? (
              <Command.Group
                heading="Indicators"
                className="[&_[cmdk-group-heading]]:label-eyebrow [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
              >
                {indicators.slice(0, 24).map((indicator) => (
                  <Command.Item
                    key={indicator.code}
                    value={indicator.code}
                    onSelect={() => go(`/terminal/indicator/${encodeURIComponent(indicator.code)}`)}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-xs',
                      'data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{indicator.name}</span>
                    <span className="shrink-0 text-2xs text-muted-foreground">
                      {indicator.sourceShortName} · {indicator.frequencyLabel}
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground/50" />
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}

            <Command.Group
              heading="Sections"
              className="[&_[cmdk-group-heading]]:label-eyebrow [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
            >
              {SECTIONS.filter(
                (s) =>
                  query.length < 2 ||
                  s.title.toLowerCase().includes(query.toLowerCase()) ||
                  s.subtitle.toLowerCase().includes(query.toLowerCase()),
              ).map((section) => (
                <Command.Item
                  key={section.key}
                  value={`section-${section.key}`}
                  onSelect={() => go(section.slug ? `/terminal/${section.slug}` : '/terminal')}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-xs',
                    'data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
                  )}
                >
                  <span className="flex-1 truncate">{section.title}</span>
                  <span className="truncate text-2xs text-muted-foreground">{section.subtitle}</span>
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group
              heading="Tools"
              className="[&_[cmdk-group-heading]]:label-eyebrow [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
            >
              {UTILITY_ROUTES.filter(
                (r) => query.length < 2 || r.title.toLowerCase().includes(query.toLowerCase()),
              ).map((route) => (
                <Command.Item
                  key={route.slug}
                  value={`tool-${route.slug}`}
                  onSelect={() => go(`/terminal/${route.slug}`)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-xs',
                    'data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
                  )}
                >
                  <span className="flex-1 truncate">{route.title}</span>
                  <span className="truncate text-2xs text-muted-foreground">{route.subtitle}</span>
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>

          <div className="flex items-center gap-3 border-t border-border px-3 py-1.5 text-[9px] text-muted-foreground">
            <span>
              <kbd className="font-mono">↑↓</kbd> navigate
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> open
            </span>
            <span>
              <kbd className="font-mono">1–9</kbd> jump to section
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
