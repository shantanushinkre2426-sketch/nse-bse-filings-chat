import { getCachedDailyBrief, getDailyBrief } from '@/server/services/ai';
import { assertTriggerAuthorised, errorResponse, json } from '@/server/api-helpers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Today's macro brief; generated on first request and cached for the day. */
export async function GET() {
  try {
    return json(await getCachedDailyBrief(), { maxAge: 900, swr: 3_600 });
  } catch (err) {
    return errorResponse(err, 'GET /api/ai/brief');
  }
}

/** Force regeneration — used by the scheduler and the manual refresh button. */
export async function POST(request: Request) {
  try {
    assertTriggerAuthorised(request);
    return json(await getDailyBrief(true));
  } catch (err) {
    return errorResponse(err, 'POST /api/ai/brief');
  }
}
