import type { Metadata } from 'next';

import { SectionView } from '@/components/terminal/section-view';

export const metadata: Metadata = { title: 'RBI & Monetary Policy' };

export default function Page() {
  return <SectionView slug="monetary" />;
}
