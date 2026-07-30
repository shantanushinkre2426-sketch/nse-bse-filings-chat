'use client';

import * as Icons from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';

import { SECTIONS, UTILITY_ROUTES } from '@/lib/sections';
import { cn } from '@/lib/utils';

/**
 * Primary navigation.
 *
 * Collapses to an icon rail below `xl` and to a slide-over on mobile. Section
 * order follows the reading order of a macro briefing: growth, then prices,
 * then policy, then the plumbing.
 */

function Icon({ name, className }: { name: string; className?: string }) {
  const Component = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[name];
  if (!Component) return <Icons.Circle className={className} />;
  return <Component className={className} />;
}

export interface SidebarProps {
  collapsed: boolean;
  onNavigate?: () => void;
  className?: string;
}

export function Sidebar({ collapsed, onNavigate, className }: SidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === '/terminal' ? pathname === '/terminal' : pathname.startsWith(href);

  return (
    <nav
      className={cn(
        'flex h-full flex-col border-r border-border bg-surface-sunken',
        collapsed ? 'w-[52px]' : 'w-[212px]',
        className,
      )}
      aria-label="Sections"
    >
      <div className="flex-1 overflow-y-auto py-2">
        <div className={cn('px-2 pb-1', collapsed && 'px-1')}>
          {!collapsed ? <p className="label-eyebrow px-1.5 pb-1">Macro</p> : null}
        </div>

        <ul className="space-y-px px-1">
          {SECTIONS.map((section) => {
            const href = section.slug ? `/terminal/${section.slug}` : '/terminal';
            const active = isActive(href);
            return (
              <li key={section.key}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  title={collapsed ? section.title : undefined}
                  className={cn(
                    'group flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs transition-colors',
                    active
                      ? 'bg-surface-raised text-foreground'
                      : 'text-muted-foreground hover:bg-surface hover:text-foreground',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center',
                      active && 'text-primary',
                    )}
                  >
                    <Icon name={section.icon} className="h-3.5 w-3.5" />
                  </span>
                  {!collapsed ? (
                    <>
                      <span className="truncate">{section.title}</span>
                      {section.shortcut ? (
                        <kbd className="ml-auto hidden font-mono text-[9px] text-muted-foreground/50 group-hover:inline">
                          {section.shortcut}
                        </kbd>
                      ) : null}
                    </>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className={cn('mt-3 px-2 pb-1', collapsed && 'px-1')}>
          {!collapsed ? <p className="label-eyebrow px-1.5 pb-1">Tools</p> : <div className="mx-2 h-px bg-border" />}
        </div>

        <ul className="space-y-px px-1">
          {UTILITY_ROUTES.map((route) => {
            const href = `/terminal/${route.slug}`;
            const active = isActive(href);
            return (
              <li key={route.slug}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  title={collapsed ? route.title : undefined}
                  className={cn(
                    'flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs transition-colors',
                    active
                      ? 'bg-surface-raised text-foreground'
                      : 'text-muted-foreground hover:bg-surface hover:text-foreground',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center', active && 'text-primary')}>
                    <Icon name={route.icon} className="h-3.5 w-3.5" />
                  </span>
                  {!collapsed ? <span className="truncate">{route.title}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {!collapsed ? (
        <div className="border-t border-border p-2.5">
          <p className="text-[9px] leading-relaxed text-muted-foreground/60">
            Data from RBI, MoSPI, NSE, CCIL, World Bank and market feeds. Series marked{' '}
            <span className="text-status-amber">REF</span> are bundled reference data pending a live
            refresh.
          </p>
        </div>
      ) : null}
    </nav>
  );
}
