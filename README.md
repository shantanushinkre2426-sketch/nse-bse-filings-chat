# India Macro Terminal

An institutional macroeconomic intelligence platform for the Indian economy.
Open it in the morning and, in two minutes, know the state of growth, prices,
monetary policy, liquidity, markets, the external account, the fiscal position
and the global backdrop.

Built as a terminal, not a dashboard: dense, keyboard-driven, dark-first, and
explicit about where every number came from and how old it is.

---

## What it tracks

**198 indicators** across 16 macro modules, each with full history, transforms,
percentile context, provenance and release scheduling.

| Module | Covers |
| --- | --- |
| Executive Summary | The 17 numbers that open the morning, plus a five-pillar regime read |
| Growth | GDP, GVA by sector, the expenditure split, per-capita and deflator |
| Inflation | CPI headline and core, the component split with a contribution chart, WPI, expectations |
| RBI & Monetary Policy | The corridor (repo, SDF, MSF), CRR/SLR, LAF liquidity, call rate, money aggregates |
| Banking | Credit and deposit growth, CD ratio, GNPA/NNPA/PCR/CRAR, sectoral credit, NBFCs |
| Markets | Benchmarks, sector heatmap, FII/DII flows, breadth, valuation |
| Fixed Income | The sovereign curve, T-bills, credit spreads, borrowing, real rates |
| Currency | Rupee crosses, REER/NEER, forward premia, reserve adequacy |
| External Sector | Trade, oil and gold imports, the current account, FDI/FPI, external debt |
| Government Finance | Deficits, GST, direct tax, capex, disinvestment, debt |
| Manufacturing | IIP and its use-based split, PMIs, core sector, capacity utilisation, logistics |
| Consumption | UPI, FASTag, autos, air traffic, card spend, consumer confidence |
| Labour | PLFS unemployment / LFPR / WPR, EPFO payrolls, rural wages, MGNREGA demand |
| Housing | RBI HPI, RESIDEX, sales, launches, inventory overhang, mortgage rates |
| Agriculture | Monsoon, reservoirs, sowing, foodgrain output, MSP, tractor sales |
| Energy | Power generation and peak demand, coal, fuels, the crude import bill |
| Global Monitor | Fed / ECB / BoE / PBOC, US prints, commodities, DXY, Baltic Dry, the India–US spread |

Plus: an economic calendar with countdowns, a categorised news desk, a
threshold alert engine, an analytics workbench (correlation, OLS, lead–lag) and
an AI layer grounded strictly on the terminal's own data.

---

## See it running

**[▶ Deploy it — one click](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fshantanushinkre2426-sketch%2Fnse-bse-filings-chat&project-name=india-macro-terminal&repository-name=india-macro-terminal&env=NEXTAUTH_SECRET&envDescription=Any%20random%20text%20at%20all%20%E2%80%94%20it%20signs%20the%20login%20cookie)**

Nothing to install. No database. No API keys.

1. Tap the button (sign in to Vercel with GitHub if it asks).
2. It asks for **`NEXTAUTH_SECRET`** — type any random text, e.g. `macro-terminal-2026`. It only signs the login cookie.
3. Tap **Deploy** and wait about two minutes.
4. Open the URL it gives you and sign in:

   > **`analyst@indiamacro.dev`** / **`terminal`**

That URL is a real `https://` address — it works on a phone, and you can share it.

**If the button misbehaves**, do it manually — same result:
go to **[vercel.com/new](https://vercel.com/new)** → *Import Git Repository* →
pick **`nse-bse-filings-chat`** → add `NEXTAUTH_SECRET` → Deploy.

### What that deployment is

**Demo mode**: the complete interface — all 16 sections, every chart, the
analytics workbench, the calendar — served from the bundled reference dataset
held in memory. No database required.

Alerts, pins, news and the live ETL need persistence, so they are switched off
and say so rather than showing fake data. Add a `DATABASE_URL` environment
variable later and they turn on.

> **A note on `http://localhost:3000` further down this page.** That is not a
> link you can open. `localhost` means *the device you are reading this on*, so
> it only works after you have started the app on that same machine yourself.

---

## Quick start

### Docker (everything, one command)

```bash
cp .env.example .env
# Set NEXTAUTH_SECRET — the stack refuses to start without it.
openssl rand -base64 32

docker compose up --build -d
docker compose run --rm terminal npx prisma migrate deploy
docker compose run --rm terminal npm run db:seed
```

Then open `http://localhost:3000` **in a browser on that same machine**.
Sign in with `analyst@indiamacro.dev` / `terminal`.

### Local development

Requires Node 22, PostgreSQL 16 and (optionally) Redis 7.

```bash
npm install
cp .env.example .env          # set DATABASE_URL and NEXTAUTH_SECRET
npx prisma migrate dev
npm run db:seed               # 198 indicators, ~31k observations, calendar, demo user
npm run dev
```

Then open `http://localhost:3000` **on that same machine**. The terminal is
fully functional at this point with **no API keys at all** — see *Data and
provenance* below for what that means.

Skipping PostgreSQL entirely also works: leave `DATABASE_URL` unset and the app
starts in demo mode against the bundled dataset.

---

## Data and provenance

The terminal draws on official sources first and market vendors last:

```
RBI DBIE · MoSPI/NSO · Ministry of Finance · CGA · GSTN · DGCI&S · DPIIT · SEBI
IMD · CWC · CEA · PPAC · EPFO · NPCI · NHB          (official)
NSE · BSE · CCIL                                     (exchange)
World Bank · IMF · OECD                              (multilateral)
FRED · Yahoo Finance · Stooq · Alpha Vantage · S&P Global · WGC   (market)
```

Each indicator declares a primary connector and an ordered fallback chain. When
Yahoo is unreachable the pipeline tries Stooq, then Alpha Vantage, then the
bundled reference dataset — so a panel degrades rather than going blank, and the
`System` page shows exactly which upstream answered.

### Bundled reference data

Every deployment ships with a curated historical dataset so the application is
useful before a single API key is configured. **These are approximations of
published prints, not an official source.** They are:

- tagged `resolvedVia: 'baseline'` in the database;
- badged **REF** on every card and in the CSV export header;
- superseded the first time a live connector answers for that series.

Do not cite them. Configure the connectors below to replace them.

### API keys (all optional)

| Variable | Unlocks | Without it |
| --- | --- | --- |
| `FRED_API_KEY` | US/global policy rates, commodities, cross-checks | Global panels fall back to Stooq / Yahoo / reference data |
| `DATA_GOV_IN_KEY` | Live MoSPI CPI, IIP and GST from the OGD platform | Those series use reference data |
| `ALPHA_VANTAGE_API_KEY` | A third FX source | Yahoo and Stooq still cover FX |
| `NEWS_API_KEY` | The news desk | News desk is empty; nothing else is affected |
| `ANTHROPIC_API_KEY` | Written AI analysis and the morning brief | A rules-based summary is generated instead, clearly labelled |

No key is required for World Bank, Yahoo Finance, Stooq, NSE or RBI DBIE.

### Every metric shows

Source · last updated · release frequency · next expected release · full
historical series · percentile within its own history · 52-week range · a
traffic light with the reasoning on hover.

---

## Architecture

```
Next.js 15 (App Router, RSC)   UI, API routes
React 19 + React Query         data fetching, refetch cadence per data class
Recharts                       institutional charting
Tailwind + Radix               design system (hand-vendored shadcn patterns)
Prisma + PostgreSQL 16         vintaged time-series warehouse
Redis 7                        two-tier cache (falls back to in-process LRU)
Node ETL + Python collectors   connector framework with fallback chains
NextAuth (JWT)                 authentication and role management
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the data model, caching
strategy, ETL contract and design decisions, and
[`docs/RUNBOOK.md`](docs/RUNBOOK.md) for operations.

### Commands

```bash
npm run dev          # development server
npm run build        # production build
npm run typecheck    # tsc --noEmit
npm test             # vitest
npm run db:seed      # reference data + demo user
npm run etl:run      # one ETL cycle  (--list, --connector=, --full, --only=)
npm run etl:worker   # long-running scheduler
```

```bash
cd python && python -m pytest tests -q   # collector tests
python python/run.py --list              # registered Python collectors
```

---

## Keyboard

| Key | Action |
| --- | --- |
| `⌘K` / `Ctrl-K` | Command palette — search every indicator, section and tool |
| `/` | Open the palette |
| `1`–`9` | Jump to a section |
| `Esc` | Close overlays |

Presentation mode (larger type, no chrome) and print mode are in the top bar.

---

## Google Sheets edition

A subset of the terminal — 36 indicators with live ETL, the same analytics and
traffic lights, a formatted dashboard and hourly auto-refresh — runs entirely
inside a Google Sheet. See [`apps-script/`](apps-script/README.md) for setup.

It covers the data, analytics and presentation layers; the Next.js interface,
Postgres vintaging, alerts, calendar, news and AI briefs are not portable to
Apps Script.

---

## Deployment

**Vercel** — `vercel.json` configures the Mumbai region, a 15-minute refresh
cron and a daily brief cron. Set `ETL_TRIGGER_SECRET` so the cron endpoints are
not publicly callable, and point `DATABASE_URL` at a pooled connection.

**Docker** — `docker compose up` runs Postgres, Redis, the web tier and the ETL
worker. The image is multi-stage, runs as a non-root user, includes a
healthcheck and uses tini to reap the Python collector child processes.

**Self-hosted** — run `npm run etl:worker` alongside `npm start`. The scheduler
computes due-ness from the database rather than in-memory timers, so restarts
are safe and two replicas will not double-run a connector.

---

## Testing

70 TypeScript tests covering the analytics engine (transforms, resampling,
regression, lead–lag, seasonality, forecasting), formatting and the Indian
fiscal calendar, catalogue integrity, traffic-light evaluation, alert
conditions, news classification and calendar generation. 18 Python tests over
the collector layer.

CI runs typecheck, tests, migrations, seed, build, an offline ETL cycle and a
live probe of every section endpoint, plus Python lint/tests and a Docker build.

---

## Licence

Source-available for evaluation. Data remains subject to the terms of each
originating source — see the provenance panel on any indicator.
