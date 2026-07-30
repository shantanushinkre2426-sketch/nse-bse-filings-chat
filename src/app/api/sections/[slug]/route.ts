import { errorResponse, json, notFound } from '@/server/api-helpers';
import { getSection } from '@/server/services/dashboard';

export const dynamic = 'force-dynamic';

/** All cards for one dashboard section, grouped as the section defines. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const section = await getSection(slug);
    if (!section) return notFound(`Section "${slug}"`);
    return json(section, { maxAge: 30, swr: 120 });
  } catch (err) {
    return errorResponse(err, 'GET /api/sections/[slug]');
  }
}
