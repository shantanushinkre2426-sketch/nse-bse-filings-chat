# Runbook

Operating India Macro Terminal.

---

## Health

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Liveness and readiness. 503 when the database is unreachable. |
| `GET /api/etl/status` | Per-connector state, run history, catalogue counts. |
| `/terminal/system` | The same, rendered. |

`/api/health` reports which features are active, derived from which credentials
are present:

```json
{
  "status": "ok",
  "database": "up",
  "observations": 30682,
  "lastEtlRun": { "connector": "derived", "status": "SUCCESS" },
  "features": { "ai": false, "fred": false, "redis": true }
}
```

A missing credential is **not** an unhealthy state. The terminal is designed to
degrade to the fallback chain, and `status` stays `ok`.

---

## Common tasks

### Refresh a single series now

```bash
npm run etl:run -- --connector=yahoo-finance --only=IN.NIFTY50
```

### Backfill full history after adding a connector

```bash
npm run etl:run -- --connector=world-bank --full
```

### See what is registered and what is enabled

```bash
npm run etl:run -- --list
```

### Trigger a refresh over HTTP

```bash
curl -X POST https://your-host/api/etl/run \
  -H "Authorization: Bearer $ETL_TRIGGER_SECRET" \
  -H 'Content-Type: application/json' \
  -d '{"connector":"rbi-dbie","full":false}'
```

### Regenerate today's brief

```bash
curl -X POST https://your-host/api/ai/brief -H "Authorization: Bearer $ETL_TRIGGER_SECRET"
```

### Re-seed reference data

Idempotent — safe on a populated database. Upserts the catalogue and inserts
only missing observations.

```bash
npm run db:seed
```

---

## Diagnosing

### A card shows a REF badge

The series has not been refreshed from a live source. Either its connector is
disabled (no credentials) or its last run resolved via `baseline`.

```bash
curl -s localhost:3000/api/etl/status | jq '.connectors[] | select(.code=="rbi-dbie")'
```

Check `enabled`, `lastRun.status` and `lastRun.resolvedVia`.

### A connector keeps failing

`/terminal/system` shows the last error verbatim. The usual causes:

| Symptom | Cause | Action |
| --- | --- | --- |
| `403` from NSE | Session cookie rejected | Normal; the connector re-primes once, then falls back. Persistent 403 means the endpoint changed. |
| `DBIE layout changed — expected columns …` | RBI restructured the export | Update `RBI_SERIES` column names in `src/server/etl/connectors/india-official.ts`. |
| `Note: ... call frequency` from Alpha Vantage | Free-tier rate limit | Expected; the connector spaces calls 13s apart. Lower the series count or upgrade. |
| `ETL_OFFLINE is set` | Offline switch enabled | Unset `ETL_OFFLINE` if this is not intentional. |
| `no observations in window` | Provider returned an empty range | Re-run with `--full`. |

### The dashboard is stale

The executive board caches for 45 seconds and the client refetches every 60.
If it is stale beyond that:

1. Check the ETL ran: `/api/etl/status`.
2. Check Redis is reachable — a dead Redis degrades to the in-process LRU,
   which is per-instance, so a multi-instance deployment will look inconsistent.
3. Force invalidation by restarting, or `redis-cli --scan --pattern 'imt:v1:*' | xargs redis-cli del`.

### Overdue series banner on the dashboard

A key indicator has not been observed within the tolerance for its frequency
(5 days for daily, 55 for monthly, 150 for quarterly). Either the source has
genuinely not published, or its connector is failing silently — check the
System page.

### A one-shot process hangs

Both the seed script and the ETL CLI exit explicitly through
`scripts/shutdown.ts`. If you add a new script, use the same helper: an open
Redis socket or the Pino transport worker will otherwise keep the event loop
alive and a cron job will never return.

---

## Database

### Migrations

```bash
npx prisma migrate dev --name <description>   # development
npx prisma migrate deploy                     # production
```

### Growth

`Observation` is the only table that grows without bound. At current cadence,
roughly 200 series × daily/monthly mixes, expect ~1M rows a year including
vintages. Indexed on `(indicatorId, date DESC)` and `(date)`.

If retention becomes a concern, prune superseded vintages older than a chosen
window — never the latest vintage per period:

```sql
DELETE FROM "Observation" o
USING (
  SELECT "indicatorId", "date", MAX("vintage") AS latest
  FROM "Observation" GROUP BY "indicatorId", "date"
) keep
WHERE o."indicatorId" = keep."indicatorId"
  AND o."date"        = keep."date"
  AND o."vintage"    <> keep.latest
  AND o."vintage"     < NOW() - INTERVAL '3 years';
```

### Backup

Reference data (`Source`, `Indicator`, `ReleaseEvent`) is reproducible from
`npm run db:seed`. What is genuinely irreplaceable is `Observation` history
collected from live sources, and user state (`User`, `Alert`, `PinnedIndicator`,
`SavedLayout`). Back those up; the rest can be rebuilt.

---

## Deployment notes

### Vercel

- Set `ETL_TRIGGER_SECRET`, or the cron endpoints fail closed and never run.
- Use a **pooled** `DATABASE_URL`; serverless functions exhaust direct
  connections quickly.
- `bom1` (Mumbai) minimises latency to Indian data sources and users.
- The Python collectors are unavailable on Vercel — the bridge disables itself
  when `python/run.py` is absent, and those series fall back.

### Docker

```bash
docker compose up --build -d
docker compose logs -f worker      # ETL activity
docker compose logs -f terminal    # request logs
```

The `worker` service runs the scheduler. Scaling it beyond one replica is safe
— due-ness is computed from the database — but offers little benefit, since the
bottleneck is upstream rate limits rather than local compute.

### Scaling the web tier

Stateless; scale horizontally. Configure `REDIS_URL` when running more than one
instance, otherwise each has its own cache and users will see values that
disagree by up to one TTL.

---

## Adding an indicator

1. Add an entry to `src/data/indicators.ts` (code, unit, frequency, polarity,
   thresholds, source, connector).
2. Add it to a section group in `src/lib/sections.ts` so it appears in the UI.
3. Either teach an existing connector to fetch it, or add a baseline entry in
   `src/data/baseline.ts` so it has history.
4. `npm run db:seed`.
5. `npm test` — `tests/domain.test.ts` enforces catalogue integrity and will
   fail if the source, connector or section reference does not resolve.

## Adding a connector

1. Implement the `Connector` interface in `src/server/etl/connectors/`.
2. Register it in `src/server/etl/registry.ts`, in dependency order.
3. Point indicators at it via `connector` and `fallbackRefs`.
4. Verify with `npm run etl:run -- --connector=<code>` and check the System page.
