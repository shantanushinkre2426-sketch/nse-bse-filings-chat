import { z } from 'zod';

import { requireSession } from '@/lib/auth';
import { deleteAlert, setAlertStatus } from '@/server/services/alerts';
import { errorResponse, json, notFound } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({ status: z.enum(['ACTIVE', 'PAUSED']) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const ok = await setAlertStatus(session.user.id, id, body.status);
    return ok ? json({ id, status: body.status }) : notFound('Alert');
  } catch (err) {
    return errorResponse(err, 'PATCH /api/alerts/[id]');
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await params;
    const ok = await deleteAlert(session.user.id, id);
    return ok ? json({ id, deleted: true }) : notFound('Alert');
  } catch (err) {
    return errorResponse(err, 'DELETE /api/alerts/[id]');
  }
}
