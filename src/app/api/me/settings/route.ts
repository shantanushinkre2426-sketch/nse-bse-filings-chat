import { z } from 'zod';

import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  theme: z.enum(['dark', 'light']).optional(),
  density: z.enum(['compact', 'comfortable']).optional(),
  defaultRange: z.enum(['1M', '3M', '6M', '1Y', '2Y', '5Y', '10Y', 'MAX']).optional(),
  sectionOrder: z.array(z.string()).max(30).optional(),
  numberLocale: z.string().max(12).optional(),
  refreshSeconds: z.number().int().min(15).max(3_600).optional(),
  emailDigest: z.boolean().optional(),
});

/** Per-user terminal preferences. Created lazily on first read. */
export async function GET() {
  try {
    const session = await requireSession();
    const settings = await prisma.userSettings.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id },
      update: {},
    });
    return json({
      ...settings,
      user: {
        email: session.user.email,
        name: session.user.name,
        role: session.user.role,
        organisation: session.user.organisation,
      },
    });
  } catch (err) {
    return errorResponse(err, 'GET /api/me/settings');
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession();
    const body = patchSchema.parse(await request.json());
    const settings = await prisma.userSettings.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, ...body },
      update: body,
    });
    return json(settings);
  } catch (err) {
    return errorResponse(err, 'PATCH /api/me/settings');
  }
}
