import { errorResponse, json } from '@/server/api-helpers';
import { getVintages } from '@/server/services/series';

export const dynamic = 'force-dynamic';

/**
 * Revision history.
 *
 * Indian GDP and CPI are restated routinely, and the revision itself is often
 * the story. This returns every vintage held for a series so the detail page
 * can show how a print has moved since it was first published.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const vintages = await getVintages(decodeURIComponent(code), 400);

    // Group by reference period, newest period first.
    const byPeriod = new Map<string, { vintage: string; value: number }[]>();
    for (const row of vintages) {
      const list = byPeriod.get(row.date) ?? [];
      list.push({ vintage: row.vintage, value: row.value });
      byPeriod.set(row.date, list);
    }

    const periods = Array.from(byPeriod.entries())
      .map(([date, prints]) => ({
        date,
        prints: prints.sort((a, b) => a.vintage.localeCompare(b.vintage)),
        revised: prints.length > 1,
        revision:
          prints.length > 1 ? prints[prints.length - 1].value - prints[0].value : null,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    return json(
      { periods, revisedCount: periods.filter((p) => p.revised).length },
      { maxAge: 600, swr: 3_600 },
    );
  } catch (err) {
    return errorResponse(err, 'GET /api/series/[code]/vintages');
  }
}
