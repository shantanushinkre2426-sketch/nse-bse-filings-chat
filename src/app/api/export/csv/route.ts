import { z } from 'zod';

import { UNIT_LABEL } from '@/lib/format';
import { errorResponse, notFound, parseQuery } from '@/server/api-helpers';
import { getSeries, isRangeKey, type RangeKey } from '@/server/services/series';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  codes: z.union([z.string(), z.array(z.string())]).transform((v) => (Array.isArray(v) ? v : v.split(','))),
  range: z
    .string()
    .default('MAX')
    .refine(isRangeKey, 'invalid range')
    .transform((v) => v as RangeKey),
  transform: z.enum(['level', 'yoy', 'qoq', 'mom', 'index100', 'diff', 'log']).default('level'),
});

function escapeCsv(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * CSV export.
 *
 * One column per series, joined on date, with a provenance header block —
 * an export that lands in a model without its source attached is worse than
 * no export at all.
 */
export async function GET(request: Request) {
  try {
    const query = parseQuery(request, querySchema);
    const codes = query.codes.map((c) => c.trim()).filter(Boolean).slice(0, 12);
    if (codes.length === 0) return notFound('Series');

    const results = await Promise.all(
      codes.map((code) => getSeries({ code, range: query.range, transform: query.transform })),
    );
    const found = results.filter((r): r is NonNullable<typeof r> => r !== null);
    if (found.length === 0) return notFound('Series');

    const header: string[] = [
      '# India Macro Terminal — series export',
      `# Generated: ${new Date().toISOString()}`,
      `# Range: ${query.range}    Transform: ${query.transform}`,
      '#',
      '# Series included:',
    ];
    for (const series of found) {
      header.push(
        `#   ${series.meta.code} — ${series.meta.name} (${UNIT_LABEL[series.meta.unit]}, ${series.meta.frequencyLabel}). ` +
          `Source: ${series.meta.source.name}${series.meta.isReferenceData ? ' [BUNDLED REFERENCE DATA — not a live official print]' : ''}.`,
      );
    }
    header.push('#');

    // Union of all dates, ascending.
    const dates = Array.from(
      new Set(found.flatMap((s) => s.points.map((p) => p.date))),
    ).sort();

    const columns = found.map((s) => new Map(s.points.map((p) => [p.date, p.value])));

    const rows: string[] = [];
    rows.push(['date', ...found.map((s) => escapeCsv(s.meta.code))].join(','));
    for (const date of dates) {
      rows.push([date, ...columns.map((col) => col.get(date)?.toString() ?? '')].join(','));
    }

    const body = `${header.join('\n')}\n${rows.join('\n')}\n`;
    const filename = `india-macro-${found.map((s) => s.meta.code).join('_').slice(0, 80)}.csv`;

    return new Response(body, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return errorResponse(err, 'GET /api/export/csv');
  }
}
