import type { Metadata } from 'next';

import { SectionView } from '@/components/terminal/section-view';

export const metadata: Metadata = { title: 'Manufacturing' };

export default function Page() {
  return <SectionView slug="manufacturing" />;
}
