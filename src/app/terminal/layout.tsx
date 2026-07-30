import { redirect } from 'next/navigation';

import { TerminalShell } from '@/components/layout/shell';
import { auth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Everything under /terminal requires a session. */
export default async function TerminalLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect('/login');

  return <TerminalShell>{children}</TerminalShell>;
}
