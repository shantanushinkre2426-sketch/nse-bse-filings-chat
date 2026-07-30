'use client';

import { AlertCircle, Loader2 } from 'lucide-react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';

import { Button, Input, Panel } from '@/components/ui/primitives';

/**
 * Sign-in.
 *
 * Intentionally spare — a single panel on the terminal's own background, with
 * the demo credentials stated plainly because this is a self-hosted analytics
 * tool, not a consumer product with a signup funnel.
 */
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') ?? '/terminal';

  const [email, setEmail] = React.useState('analyst@indiamacro.dev');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = await signIn('credentials', { email, password, redirect: false });

    if (result?.error) {
      setError('Those credentials were not recognised.');
      setPending(false);
      return;
    }

    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      {/* Faint grid, the only decorative element in the application. */}
      <div className="pointer-events-none fixed inset-0 hairline-grid opacity-[0.35]" aria-hidden />

      <div className="relative w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-semibold tracking-tight">
            INDIA<span className="text-primary">MACRO</span>
          </h1>
          <p className="mt-1 text-2xs uppercase tracking-label text-muted-foreground">
            Macroeconomic Intelligence Terminal
          </p>
        </div>

        <Panel className="p-5">
          <form onSubmit={onSubmit} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="email" className="label-eyebrow">
                Email
              </label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="password" className="label-eyebrow">
                Password
              </label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                autoFocus
              />
            </div>

            {error ? (
              <div className="flex items-start gap-1.5 border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-2xs text-destructive">
                <AlertCircle className="mt-px h-3 w-3 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              {pending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </Panel>

        <p className="mt-3 text-center text-2xs leading-relaxed text-muted-foreground">
          Demo account: <span className="font-mono text-foreground/80">analyst@indiamacro.dev</span> /{' '}
          <span className="font-mono text-foreground/80">terminal</span>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <LoginForm />
    </React.Suspense>
  );
}
