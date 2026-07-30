# Architecture

How India Macro Terminal is put together, and why.

---

## 1. Shape of the system

```
                 ┌──────────────────────────────────────────────┐
   Browser ─────▶│  Next.js 15 App Router                       │
                 │   • RSC pages under /terminal (auth-gated)   │
                 │   • Route handlers under /api                │
                 └───────────────┬──────────────────────────────┘
                                 │
                 ┌───────────────▼──────────────────────────────┐
                 │  Service layer  (src/server/services)        │
                 │   series · dashboard · calendar · alerts     │
                 │   news · ai · indicator-status               │
                 └───────┬───────────────────────┬──────────────┘
                         │                       │
              ┌──────────▼─────────┐   ┌─────────▼──────────┐
              │  Cache (Redis or   │   │  Prisma / Postgres │
              │  in-process LRU)   │   │  time-series store │
              └────────────────────┘   └─────────▲──────────┘
                                                 │
                 ┌───────────────────────────────┴──────────────┐
                 │  ETL  (src/server/etl)                       │
                 │   registry → pipeline → connectors           │
                 │   scheduler (worker) or Vercel Cron          │
                 └───────────┬──────────────────────────────────┘
                             │
        ┌────────────────────┼─────────────────────┐
        ▼                    ▼                     ▼
  Node connectors    Python collectors      Bundled reference
  (HTTP/JSON/CSV)    (HTML, spreadsheets)   dataset (offline)
```

---

## 2. Data model

The core is a time-series warehouse: `Indicator` describes a series,
`Observation` holds the points, `Source` records provenance. Everything else
(calendar, alerts, news, AI reports, user state) hangs off that spine.

### Vintaging

Indian macro data is revised routinely — the NSO restates quarterly GDP twice,
CPI carries provisional prints, the CGA revises fiscal accounts monthly. So the
natural key is `(indicatorId, date, vintage)`:

- `date` is the **period** the observation describes, period-end convention.
- `vintage` is the **publication date** of that print.
- The latest vintage for a period is the current value; earlier ones are kept.

This makes three things possible that a flat `(indicator, date, value)` table
cannot: revision history on the indicator page, honest "as it was known then"
analysis, and idempotent re-ingestion.

Reads collapse vintages in the service layer
(`loadPointsUncached` in `src/server/services/series.ts`) — last write per
period wins. `getVintages` exposes the full history.

### Units and polarity

`Unit` is a closed enum, and `formatValue` owns every prefix, suffix and
decimal decision. Nothing in the UI hand-formats a number.

`Polarity` says which direction is economically favourable. It drives the
traffic light and the red/green colouring of deltas — a falling inflation print
is green, a falling GDP print is red, and neither needs a special case in a
component.

---

## 3. The ETL layer

### The connector contract

A connector knows how to obtain series from one provider and return canonical
points. It never touches the database. Persistence, vintaging, cache
invalidation and run bookkeeping all live in `pipeline.ts`, which keeps
connectors trivially unit-testable.

```ts
interface Connector {
  code: string;
  sourceCode: string;          // provenance
  intervalMinutes: number;     // how often the scheduler runs it
  fallbacks?: string[];        // tried in order when this yields nothing
  isEnabled(): boolean;        // false when credentials are missing
  run(ctx): Promise<{ series: SeriesUpdate[]; warnings?: string[] }>;
}
```

### Fallback chains

Every indicator declares a primary connector and an ordered fallback list. When
the primary fails or returns nothing, `runConnector` walks the chain, and the
resolved source is recorded on the `EtlRun` row and surfaced on the System page.

The last link in every chain is `baseline`, which reads the bundled dataset and
needs no network. That is what makes the terminal work on a cold install.

### Write semantics

`writeSeries` reads the existing latest value per period first and skips
unchanged points. Consequences:

- Re-running the pipeline the same day is close to a no-op.
- A changed value creates a new vintage rather than mutating history.
- Row counts in `EtlRun` mean "genuinely new or revised", which makes them a
  useful health signal rather than noise.

### Scheduling

Two interchangeable mechanisms:

- **Vercel Cron** hits `/api/cron/refresh` every 15 minutes; the handler
  computes which connectors are due and runs only those.
- **The worker** (`npm run etl:worker`) ticks every minute and does the same.

Both compute due-ness from `EtlRun.startedAt` in the database, not from
in-memory timers. A restart therefore does not re-run everything, and two
replicas will not double-run a connector. Failed connectors back off to a
quarter of their normal interval, floored at five minutes.

### Derived series

Six of the most-watched numbers on a macro desk are arithmetic on two others —
the 10s2s slope, the India–US spread, the real policy rate, the real 10-year,
market cap to GDP, and import cover. They are computed in the ETL layer rather
than the UI so they get history, percentiles, alerts, CSV export and
correlation analysis for free, exactly like a primary series.

Inputs on different calendars are joined by carrying the slower series forward
(`carryForwardJoin`), which is the correct as-of semantics for, say, a daily
yield against a monthly CPI print.

---

## 4. Caching

Two tiers, in `src/lib/cache.ts`:

1. **Redis** when `REDIS_URL` is set.
2. **A bounded in-process LRU** always, capped at 2,000 entries.

A dead Redis never surfaces as a 500 — errors are logged and the memory tier
answers. A single-container deployment or a CI run therefore still gets caching
semantics without standing up Redis.

TTLs are tuned to release cadence rather than picked uniformly:

| Class | TTL | Applies to |
| --- | --- | --- |
| `realtime` | 30s | Intraday quotes |
| `board` | 45s | Assembled dashboard payloads |
| `daily` | 5m | Daily series after the close |
| `macro` | 30m | Monthly and quarterly prints |
| `reference` | 1h | Indicator catalogue, sources |
| `ai` | 6h | Model output |

The pipeline invalidates by prefix for exactly the series that changed, then
drops `board:` and `section:` wholesale. The reference catalogue stays warm.

One trap worth knowing: a cached Prisma row round-trips through JSON, so `Date`
fields come back as strings. `getIndicator` revives them, so callers can rely on
the Prisma types regardless of hit or miss.

---

## 5. The analytics engine

`src/lib/analytics.ts` is pure, dependency-free and isomorphic — the same
functions run in the ETL worker, in route handlers and in the browser for
client-side overlays.

Notable decisions:

- **Frequency-aware joins.** `alignAcrossFrequencies` resamples both series to
  the coarser frequency before correlating. Exact-date matching between a daily
  yield and a monthly CPI print finds almost nothing, because month-end dates
  rarely fall on a business day — and the handful of accidental matches produce
  a meaningless correlation.
- **Lead–lag convention.** `r(lag) = corr(a[t], b[t + lag])`. A positive lag
  means `a` leads `b`. Stated in the code, on the chart axis and in the
  interpretation text, because getting this backwards silently inverts the
  conclusion.
- **Period-end arithmetic.** Month-based frequencies snap to the last day of the
  target month. Naive month addition on 31 May lands on 1 July.
- **Forecasting is deliberately simple.** Holt's linear trend with a damped
  slope and an empirical interval widened by `√h`. It is labelled a baseline
  projection, not a house view, wherever it appears.
- **Percentile over z-score for the UI.** "84th percentile of its own history"
  is legible to anyone; "+1.0σ" is not. Both are computed; the card shows the
  percentile and the detail page shows both.

---

## 6. Traffic lights

Two mechanisms, in priority order (`indicator-status.ts`):

1. **Explicit thresholds** on the indicator, encoding a desk convention — CPI
   green below 4%, amber to 6%, red beyond. These always win when set.
2. **Distributional fallback.** Without thresholds, the reading is scored
   against its own history: beyond 1σ in the unfavourable direction is amber,
   beyond 2σ is red.

A `NEUTRAL` series with no thresholds stays grey. There is no defensible "good"
direction for the Nifty P/B without a house view, and inventing one would be
worse than showing nothing.

Every light carries a one-sentence reason on hover.

---

## 7. Frontend

### Rendering strategy

Pages under `/terminal` are server components that check the session and then
mount client components. Data fetching is client-side through React Query
rather than RSC, because the terminal polls: a card must be able to refresh
without a server round-trip for the whole tree.

Refetch cadence is declared once per data class in `src/hooks/use-terminal.ts`
(`CADENCE.live` / `board` / `macro` / `reference`) and inherited by every panel.

### The design system

Hand-vendored shadcn/ui patterns — Radix primitives, CVA variants,
`tailwind-merge` — rather than the CLI, so there is no registry dependency and
every component is in-tree and editable.

All semantic colour lives in CSS custom properties, so light mode is a variable
swap rather than a second set of utilities. Recharts writes colours as SVG
presentation attributes, which do not resolve `var()`, so `useChartTheme()`
reads the computed token values at runtime and hands the library concrete
`hsl()` strings. One source of truth; theme switches stay live.

Fonts are resolved from the platform rather than fetched at build time, so the
terminal builds and renders identically in air-gapped environments.

### Density

`text-2xs` (11px) for labels, `text-xs` (12px) for data, tabular figures
everywhere numbers live, hairline borders, 2–3px radii. The chrome recedes so
only data carries colour.

---

## 8. Security

- Credentials are bcrypt-hashed; the authorize path compares against a dummy
  hash when the account does not exist, so response time does not reveal
  registered addresses.
- JWT sessions, 12-hour expiry. Chosen over database sessions because the
  terminal polls several endpoints a minute and a session lookup per request is
  wasted work.
- `/api/etl/*` and `/api/cron/*` require `ETL_TRIGGER_SECRET`. If the secret is
  unset the guard **fails closed in production** and allows only non-production
  environments — a misconfigured deployment does not expose the ETL trigger.
- Security headers (`X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy`) are set in `next.config.mjs`.
- Secrets are redacted from logs by Pino's `redact` configuration.
- The AI layer is grounded on a context block assembled from the database and
  instructed never to state a figure absent from it.
- The Markdown renderer builds React children and never uses
  `dangerouslySetInnerHTML`, so model output cannot inject markup.

---

## 9. Testing

`tests/analytics.test.ts` — the quant core. Known-answer tests: a series with an
injected June bump must show June seasonality; a lagged copy must show its lag
at the right sign; a fitted line must recover its slope and intercept.

`tests/domain.test.ts` — invariants that would otherwise fail silently in
production: every indicator references a real source, every section references
a real indicator, thresholds come in pairs, connector names resolve, generated
baseline series are deterministic and stay in bounds, calendar events never land
on a weekend.

`tests/format.test.ts` — Indian digit grouping, fiscal-year labelling, and the
em-dash-not-zero rule for missing values.

`python/tests/` — the collector contract, agency number formats, offline
enforcement and the CLI's stdout purity.

---

## 10. Known limitations

- **Bundled reference data is not an official source.** It exists so the
  terminal is useful before keys are configured, and it is badged everywhere it
  appears. Configure the connectors for anything you intend to cite.
- **Consensus figures on the calendar are not populated** — there is no free
  source for Indian economist consensus. The column exists in the schema and
  the UI; a survey provider would fill it.
- **The forecast is a baseline, not a model.** Damped-trend exponential
  smoothing with an empirical interval. It is not competing with the RBI's own
  projections and does not claim to.
- **Sector heatmap windows are approximate** for non-daily series, since the
  lookback is expressed in observations rather than calendar days.
- **NSE endpoints are unofficial.** They are cookie-gated and change without
  notice; the connector re-primes its session once on rejection and then falls
  through to the chain.
