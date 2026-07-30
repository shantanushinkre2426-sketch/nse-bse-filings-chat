'use client';

import * as SeparatorPrimitive from '@radix-ui/react-separator';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Base primitives.
 *
 * Deliberately austere: a terminal's chrome should be invisible. Borders are
 * hairlines, radii are small, and the only saturated colour in the system is
 * the amber accent — everything else is a grey with a job.
 */

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 select-none',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        outline: 'border border-border bg-transparent hover:bg-accent hover:text-accent-foreground',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-8 px-3',
        sm: 'h-7 px-2 text-2xs',
        xs: 'h-6 px-1.5 text-2xs',
        lg: 'h-9 px-4 text-sm',
        icon: 'h-8 w-8',
        'icon-sm': 'h-7 w-7',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size }), className)} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';

// ---------------------------------------------------------------------------
// Panel — the terminal's fundamental container
// ---------------------------------------------------------------------------

export const Panel = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('border border-border bg-surface', className)}
      {...props}
    />
  ),
);
Panel.displayName = 'Panel';

export function PanelHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-3 border-b border-border px-3 py-2',
        className,
      )}
    >
      <div className="min-w-0">
        <h3 className="label-eyebrow">{title}</h3>
        {subtitle ? (
          <p className="mt-0.5 truncate text-2xs text-muted-foreground/80">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Badge
// ---------------------------------------------------------------------------

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-sm border px-1.5 py-px text-2xs font-medium uppercase tracking-label',
  {
    variants: {
      variant: {
        default: 'border-border bg-surface-raised text-muted-foreground',
        outline: 'border-border text-muted-foreground',
        accent: 'border-primary/30 bg-primary/10 text-primary',
        pos: 'border-pos/30 bg-pos/10 text-pos',
        neg: 'border-neg/30 bg-neg/10 text-neg',
        warn: 'border-status-amber/30 bg-status-amber/10 text-status-amber',
        muted: 'border-transparent bg-muted text-muted-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

// ---------------------------------------------------------------------------
// Separator, Skeleton, Input
// ---------------------------------------------------------------------------

export const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(({ className, orientation = 'horizontal', decorative = true, ...props }, ref) => (
  <SeparatorPrimitive.Root
    ref={ref}
    decorative={decorative}
    orientation={orientation}
    className={cn(
      'shrink-0 bg-border',
      orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px',
      className,
    )}
    {...props}
  />
));
Separator.displayName = 'Separator';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('relative overflow-hidden bg-muted/60', className)}
      {...props}
    >
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-foreground/[0.04] to-transparent" />
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex h-8 w-full rounded-md border border-input bg-surface-sunken px-2.5 text-xs text-foreground',
        'placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

// ---------------------------------------------------------------------------
// Status dot — the traffic light, used in a dozen places
// ---------------------------------------------------------------------------

const STATUS_CLASS = {
  green: 'bg-status-green',
  amber: 'bg-status-amber',
  red: 'bg-status-red',
  grey: 'bg-status-grey',
} as const;

export function StatusDot({
  status,
  className,
  pulse = false,
}: {
  status: keyof typeof STATUS_CLASS;
  className?: string;
  pulse?: boolean;
}) {
  return (
    <span className={cn('relative inline-flex h-1.5 w-1.5 shrink-0', className)}>
      {pulse && status !== 'grey' ? (
        <span
          className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', STATUS_CLASS[status])}
        />
      ) : null}
      <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', STATUS_CLASS[status])} />
    </span>
  );
}

// ---------------------------------------------------------------------------
// Delta — signed change with market colouring
// ---------------------------------------------------------------------------

export function Delta({
  value,
  children,
  className,
  invert = false,
}: {
  /** Sign source. Colouring ignores magnitude. */
  value: number | null | undefined;
  children: React.ReactNode;
  className?: string;
  /** For series where down is good (inflation, unemployment). */
  invert?: boolean;
}) {
  const direction =
    value === null || value === undefined || !Number.isFinite(value) || value === 0
      ? 'flat'
      : value > 0
        ? 'up'
        : 'down';

  const good = invert ? direction === 'down' : direction === 'up';
  const colour =
    direction === 'flat' ? 'text-flat' : good ? 'text-pos' : 'text-neg';

  return <span className={cn('tnum', colour, className)}>{children}</span>;
}

export function TrendGlyph({
  direction,
  className,
}: {
  direction: 'up' | 'down' | 'flat';
  className?: string;
}) {
  const glyph = direction === 'up' ? '▲' : direction === 'down' ? '▼' : '—';
  return <span className={cn('text-[9px] leading-none', className)}>{glyph}</span>;
}
