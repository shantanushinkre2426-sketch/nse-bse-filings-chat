import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

/**
 * Lint configuration.
 *
 * Next.js core-web-vitals plus TypeScript. Rules that fight the codebase's own
 * conventions are turned off deliberately rather than suppressed inline.
 */
export default [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'python/**',
      'src/generated/**',
      'next-env.d.ts',
    ],
  },
  {
    rules: {
      // The API boundary is validated with Zod; `any` is used only where a
      // provider's payload genuinely is unknown, and is narrowed immediately.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Chart libraries and Prisma models legitimately use non-null assertions
      // after an explicit presence check.
      '@typescript-eslint/no-non-null-assertion': 'off',
      'react/no-unescaped-entities': 'off',
    },
  },
];
