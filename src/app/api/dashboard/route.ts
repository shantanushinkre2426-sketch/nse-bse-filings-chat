import { errorResponse, json } from '@/server/api-helpers';
import { getDashboard } from '@/server/services/dashboard';

export const dynamic = 'force-dynamic';

/** Executive summary board: key cards, regime strip, market snapshot, calendar. */
export async function GET() {
  try {
    return json(await getDashboard(), { maxAge: 30, swr: 120 });
  } catch (err) {
    return errorResponse(err, 'GET /api/dashboard');
  }
}
