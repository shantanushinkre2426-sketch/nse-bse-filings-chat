import { z } from 'zod';

import { requireSession } from '@/lib/auth';
import { ask } from '@/server/services/ai';
import { errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const bodySchema = z.object({
  question: z.string().trim().min(3).max(1_000),
  /** Indicator codes to include in full in the grounding context. */
  codes: z.array(z.string()).max(6).default([]),
});

/** Ask the terminal a question, answered strictly from its own data. */
export async function POST(request: Request) {
  try {
    await requireSession();
    const body = bodySchema.parse(await request.json());
    const result = await ask(body.question, body.codes);
    return json(result);
  } catch (err) {
    return errorResponse(err, 'POST /api/ai/ask');
  }
}
