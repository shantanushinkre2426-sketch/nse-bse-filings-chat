import type { Metadata } from 'next';

import { IndicatorDetail } from '@/components/terminal/indicator-detail';
import { getIndicator } from '@/server/services/series';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const indicator = await getIndicator(decodeURIComponent(code));
  return { title: indicator?.name ?? decodeURIComponent(code) };
}

export default async function IndicatorPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <IndicatorDetail code={decodeURIComponent(code)} />;
}
