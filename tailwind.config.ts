import type { Config } from 'tailwindcss';

/**
 * India Macro Terminal — design tokens.
 *
 * The palette is deliberately desaturated: a terminal is read for eight hours a
 * day, so chrome recedes and only data carries colour. All semantic colours are
 * declared as CSS variables in `globals.css` so light mode is a variable swap
 * rather than a second set of utilities.
 */
const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1rem',
      screens: { '2xl': '1600px' },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        'border-strong': 'hsl(var(--border-strong))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        surface: {
          DEFAULT: 'hsl(var(--surface))',
          raised: 'hsl(var(--surface-raised))',
          sunken: 'hsl(var(--surface-sunken))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        // Market semantics — never use red/green Tailwind defaults for data.
        pos: 'hsl(var(--pos))',
        neg: 'hsl(var(--neg))',
        flat: 'hsl(var(--flat))',
        // Traffic-light status for indicator health.
        status: {
          green: 'hsl(var(--status-green))',
          amber: 'hsl(var(--status-amber))',
          red: 'hsl(var(--status-red))',
          grey: 'hsl(var(--status-grey))',
        },
        // Categorical series palette for multi-line charts.
        series: {
          1: 'hsl(var(--series-1))',
          2: 'hsl(var(--series-2))',
          3: 'hsl(var(--series-3))',
          4: 'hsl(var(--series-4))',
          5: 'hsl(var(--series-5))',
          6: 'hsl(var(--series-6))',
          7: 'hsl(var(--series-7))',
          8: 'hsl(var(--series-8))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '0.875rem', letterSpacing: '0.02em' }],
        xs: ['0.75rem', { lineHeight: '1rem' }],
      },
      letterSpacing: {
        label: '0.08em',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'tick-up': {
          '0%': { backgroundColor: 'hsl(var(--pos) / 0.22)' },
          '100%': { backgroundColor: 'transparent' },
        },
        'tick-down': {
          '0%': { backgroundColor: 'hsl(var(--neg) / 0.22)' },
          '100%': { backgroundColor: 'transparent' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.16s ease-out',
        'accordion-up': 'accordion-up 0.16s ease-out',
        'fade-in': 'fade-in 0.2s ease-out',
        'tick-up': 'tick-up 0.9s ease-out',
        'tick-down': 'tick-down 0.9s ease-out',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
