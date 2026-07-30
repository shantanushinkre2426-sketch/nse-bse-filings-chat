# India Macro Terminal — Google Sheets edition

A working macro terminal inside a Google Sheet: live ETL, the same analytics and
traffic-light logic as the web application, a formatted dashboard with native
sparklines, and hourly auto-refresh.

**This is not the full application.** See [What this is and is not](#what-this-is-and-is-not).

---

## Install (about five minutes)

1. Create a new Google Sheet.
2. **Extensions ▸ Apps Script**.
3. Delete the stub `Code.gs`.
4. Create one file per `.gs` in this folder and paste the contents:
   `Config.gs`, `Sources.gs`, `Analytics.gs`, `Store.gs`, `Dashboard.gs`, `Main.gs`.
   *(File ▸ New ▸ Script file. Names must match — Apps Script shares one global
   scope, but keeping the names makes the project navigable.)*
5. Click the gear ▸ **Project Settings** ▸ tick **Show `appsscript.json`**.
   Open it and replace the contents with this folder's `appsscript.json`.
6. **Save**, then reload the spreadsheet.
7. A **📊 Terminal** menu appears. Choose **Set up / repair sheets**.
8. Google asks for authorisation — it needs to reach the data sources and write
   to the sheet. Approve it. (It's your own script; the "unverified app" warning
   is normal — click *Advanced ▸ Go to project*.)
9. Choose **Yes** when asked to fetch. First run takes 30–60 seconds.

You now have a populated **Dashboard**.

### Unlock the global monitor

Stooq and World Bank need no key and work immediately. For the Fed, ECB, US CPI,
Treasuries and India CPI/IIP:

1. Get a free key at <https://fredaccount.stlouisfed.org/apikeys> (one minute).
2. **Terminal ▸ Set FRED API key…**, paste it.
3. **Terminal ▸ Refresh now**.

### Auto-refresh

**Terminal ▸ Enable hourly auto-refresh.** Market series update hourly; the full
catalogue refreshes daily at 07:00 IST, before the Indian open.

---

## What you get

**36 indicators** across Growth, Inflation, Monetary, Markets, Currency,
External, Commodities and Global.

Each row shows the level, the change, the reference period, the 52-week low and
high, position within that range, percentile against its own history, a
sparkline, and a traffic light with the reasoning in a cell note.

### Sources

| Source | Key | Covers |
| --- | --- | --- |
| Stooq | none | Nifty, Sensex, S&P 500, Shanghai, rupee crosses, DXY, Brent, WTI, gold, silver, copper |
| World Bank | none | India GDP growth and level, GDP per capita, current account, investment rate, external debt, FDI |
| FRED | free | Fed funds, ECB deposit rate, US 2Y/10Y, US CPI, US unemployment, India CPI, India IIP |
| Manual sheet | — | Repo rate, CRR, 10Y G-Sec, PMI manufacturing and services, FX reserves |

### The Manual sheet

RBI policy rates, the PMIs, the G-Sec yield and weekly FX reserves have no free
API — the same constraint the web application faces. The `Manual` sheet is a
plain `Code | Date | Value` table that the pipeline treats as just another
source, so hand-entered numbers get identical statistics, sparklines and traffic
lights. It ships pre-seeded; replace those with current prints.

### Custom functions

Use terminal data anywhere in your workbook:

```
=IMT("IN.NIFTY50")                → latest level
=IMT("IN.CPI.YOY", "change")      → change versus the previous print
=IMT("IN.USDINR", "percentile")   → percentile within its own history
=IMT("GLOBAL.OIL.BRENT","status") → green / amber / red
=IMT_HISTORY("IN.USDINR", 250)    → 250-row date/value range, ready to chart
```

Fields: `value` (default), `change`, `changepct`, `date`, `high52`, `low52`,
`percentile`, `zscore`, `status`.

---

## Design notes

**Batched I/O.** Apps Script's cost is round trips to the spreadsheet, not
computation. Every read and write here is a single `getValues`/`setValues` over
the whole range. Rewriting ~20,000 rows takes well under a second; cell-by-cell
would exceed the six-minute execution limit.

**Dates as text.** Observations are stored as `yyyy-MM-dd` strings, not Date
objects, so changing the spreadsheet's timezone can never shift a print by a day.

**A genuine 52-week window.** The high/low uses a real 365-day lookback rather
than "the last N observations" — for an irregular series like the repo rate the
latter reaches back years and reports a low the market has not seen since 2020.

**Rates are treated as rates.** For `%` series the change column shows
percentage *points*, not a percentage change of a percentage: a move from 0.25%
to 3.60% inflation is not a 1,340% increase.

**Locking.** `refreshAll` and the trigger take a script lock, because the store
is rewritten wholesale and overlapping runs would otherwise lose data.

**Interruption safety.** The store is merged per indicator, so a run cut short by
the execution limit leaves the sheet consistent and the next run continues.

**Quota headroom.** A full refresh makes ~36 `UrlFetchApp` calls. Consumer
accounts allow 20,000 a day, so hourly refreshing uses roughly 4% of the budget.

---

## What this is and is not

**Is:** the data acquisition, storage, analytics and presentation layers,
faithfully ported. The statistics and traffic lights produce the same answers as
the web application — verified against the same test cases.

**Is not**, and cannot be, in Apps Script:

- The Next.js/React interface — no server, no SSR, no npm.
- PostgreSQL with vintaged observations, so no revision history.
- Redis caching, the connector fallback chains, the ETL run ledger.
- Authentication, roles, per-user pins and saved layouts.
- The alert engine, economic calendar, news desk and AI briefs.
- 198 indicators — this covers 36, being those with a free, reliable feed.

Apps Script has no npm, no persistent server, and a six-minute execution
ceiling. Anything claiming to run the whole platform inside it would not work.

For the complete terminal, run the Next.js application — see the repository
[README](../README.md).

---

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| No **Terminal** menu | Reload the spreadsheet; `onOpen` runs on load. |
| `Authorization required` | Run any menu item once and approve the prompts. |
| FRED rows blank | No key set — **Terminal ▸ Set FRED API key…** |
| A Stooq row is empty | That symbol changed. Check **Terminal ▸ Show pipeline log** for the exact error. |
| `Exceeded maximum execution time` | Rare. Re-run; the merge is incremental and picks up where it stopped. |
| Sparklines missing | The series needs at least two observations. |
| Manual rows ignored | The `Code` must match the catalogue exactly, and the date must be `yyyy-mm-dd`. |

**Terminal ▸ Show pipeline log** records every fetch with its status and error.
