import { z } from 'zod';

import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isDemoMode } from '@/server/data-source';
import { getIndicatorCards } from '@/server/services/series';
import { errorResponse, json, notFound } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

const postSchema = z.object({ code: z.string().min(1) });
const deleteSchema = z.object({ code: z.string().min(1) });

/** Pinned indicators, returned as full cards so the rail renders in one call. */
export async function GET() {
  try {
    const session = await requireSession();
    // Nothing to persist to without a database; the rail hides itself.
    if (isDemoMode()) return json({ cards: [], demo: true });
    const pins = await prisma.pinnedIndicator.findMany({
      where: { userId: session.user.id },
      orderBy: { position: 'asc' },
      select: { indicator: { select: { code: true } } },
    });
    const cards = await getIndicatorCards(pins.map((p) => p.indicator.code));
    return json({ cards });
  } catch (err) {
    return errorResponse(err, 'GET /api/me/pins');
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    if (isDemoMode()) return json({ error: 'Pinning needs a database' }, { status: 501 });
    const { code } = postSchema.parse(await request.json());

    const indicator = await prisma.indicator.findUnique({ where: { code }, select: { id: true } });
    if (!indicator) return notFound(`Indicator "${code}"`);

    const count = await prisma.pinnedIndicator.count({ where: { userId: session.user.id } });
    await prisma.pinnedIndicator.upsert({
      where: { userId_indicatorId: { userId: session.user.id, indicatorId: indicator.id } },
      create: { userId: session.user.id, indicatorId: indicator.id, position: count },
      update: {},
    });

    return json({ code, pinned: true }, { status: 201 });
  } catch (err) {
    return errorResponse(err, 'POST /api/me/pins');
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireSession();
    if (isDemoMode()) return json({ error: 'Pinning needs a database' }, { status: 501 });
    const { code } = deleteSchema.parse(await request.json());
    const result = await prisma.pinnedIndicator.deleteMany({
      where: { userId: session.user.id, indicator: { code } },
    });
    return result.count > 0 ? json({ code, pinned: false }) : notFound(`Pin for "${code}"`);
  } catch (err) {
    return errorResponse(err, 'DELETE /api/me/pins');
  }
}
