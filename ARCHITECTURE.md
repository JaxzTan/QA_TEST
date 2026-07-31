# Architecture

QA_TEST is three independently-versioned npm projects in one repo, wired together
by a shared file (`playwright/test-results/results.json`) rather than a shared
package or library.

```
┌────────────────┐   npx playwright test    ┌──────────────────────────┐
│  server/       │ ───────────────────────▶ │  playwright/              │
│  Express API   │   (child_process.spawn)  │  e2e suite vs. live GSC   │
│                │                          │  site                     │
│  POST /api/runs│ ◀─────────────────────── │                           │
│  GET /api/runs │   test-results/results.json (Playwright JSON reporter)│
│  GET /api/runs/│                          └──────────────────────────┘
│      :id       │
└───────▲────────┘
        │ HTTP (proxied /api → :4000)
        │
┌───────┴────────┐
│  dashboard/    │
│  React + Vite  │
│  trigger + UI  │
└────────────────┘
```

## 1. `playwright/` — the e2e suite

Page Object Model suite targeting the live GSC booking app
(`https://epaymentwebapp.gsc.com.my`, an Angular SPA), entered via
[`playwright.config.ts`](playwright/playwright.config.ts).

- **Test data is never hardcoded.** [`fixtures/catalogue.ts`](playwright/fixtures/catalogue.ts)
  fetches GSC's own now-showing catalogue at runtime (from a Nuxt `state.js` payload on
  the marketing site) so specs stay valid as the movie lineup rotates.
- **Safety guard.** [`utils/guards.ts`](playwright/utils/guards.ts) blocks every
  payment-gateway host via a shared fixture ([`fixtures/test-base.ts`](playwright/fixtures/test-base.ts)),
  so no run can complete a real purchase. `workers: 1` and no CI schedule keep the
  suite polite against a third-party production site.
- **Login-gated funnel.** GSC has no guest booking — the ticket/seat/pricing/checkout
  specs in `tests/03-09-authenticated-funnel.spec.ts` are skipped unless
  `GSC_MOBILE`/`GSC_PASSWORD` are set ([`fixtures/auth.ts`](playwright/fixtures/auth.ts)).
- **Output.** The `json` reporter writes `test-results/results.json`; the `html`
  reporter writes `playwright-report/`. `server/` only consumes the JSON file.

Full details, gotchas, and the skip list live in [playwright/README.md](playwright/README.md).
The original task-by-task build plan and execution log are in [docs/plan.md](docs/plan.md).

## 2. `server/` — run orchestration API

Express + TypeScript API ([`src/app.ts`](server/src/app.ts)) with three modules:

- [`src/runner.ts`](server/src/runner.ts) — `runPlaywrightTests(runId)` deletes any
  stale `results.json`, then spawns `npx playwright test` with `cwd` set to
  `playwright/`. On process exit it reads and parses `results.json`; a missing or
  unparseable file marks the run `errored` with `stderr`/the parse error attached.
- [`src/report.ts`](server/src/report.ts) — `flattenReport()` walks Playwright's
  nested `suites[].specs[].tests[].results[]` JSON tree into a flat `TestResult[]`
  (title, file, status, duration, error) plus a pass/fail/skip `RunSummary`. Only the
  last `results` entry per test is used (i.e. the outcome after retries).
- [`src/store.ts`](server/src/store.ts) — an **in-memory** `Map<string, RunRecord>`
  (`createRun`, `updateRun`, `getRun`, `listRuns`, `hasActiveRun`). No persistence:
  runs disappear on server restart, and only one run may be `running` at a time
  (`hasActiveRun()` backs the 409 in the POST route).

Routes ([`src/routes/runs.ts`](server/src/routes/runs.ts)):

| Method & path | Behavior |
|---|---|
| `GET /api/health` | `{ status: 'ok' }` |
| `POST /api/runs` | 409 if a run is already in progress; otherwise creates a run, fires `runPlaywrightTests` (fire-and-forget), returns `201 { id }` immediately — the run finishes asynchronously |
| `GET /api/runs` | All runs, newest `startedAt` first |
| `GET /api/runs/:id` | One run's full record (404 if unknown) |

Types are centralized in [`src/types.ts`](server/src/types.ts) (`RunStatus`,
`RunRecord`, `TestResult`, `RunSummary`) and shared across `runner`/`report`/`store`/`routes`.

The API and the e2e suite are coupled only by a relative filesystem path
(`PLAYWRIGHT_DIR` in `runner.ts` resolves to `../../playwright` from `server/src`)
and by the shape of Playwright's JSON reporter output — there is no shared package.

## 3. `dashboard/` — frontend

React 18 + Vite + TypeScript. `vite.config.ts` proxies `/api` to `http://localhost:4000`
in dev, matching the server's default port — no CORS handling needed. [`src/App.tsx`](dashboard/src/App.tsx)
composes five components around one piece of state (the currently-viewed run id):

- [`src/api/runs.ts`](dashboard/src/api/runs.ts) — thin `fetch` wrappers: `triggerRun()`,
  `getRun(id)`, `listRuns()`, mirroring the server's `RunRecord`/`TestResult`/`RunSummary`
  shapes in [`src/types.ts`](dashboard/src/types.ts).
- [`src/hooks/usePollRun.ts`](dashboard/src/hooks/usePollRun.ts) — polls `getRun(id)`
  every 2s while `status === 'running'`, stops once it isn't. Tolerates up to 3
  consecutive fetch failures (resetting the counter on any success) before giving up,
  so a single dropped request doesn't strand the UI on a stale error while the run is
  still progressing server-side.
- [`src/components/RunTrigger.tsx`](dashboard/src/components/RunTrigger.tsx) — the
  "Run Tests" button; calls `triggerRun()` and reports the new run id up to `App`.
- [`src/components/RunToast.tsx`](dashboard/src/components/RunToast.tsx) — pops up for
  6s once a run's status leaves `'running'`, showing pass/fail counts or the error.
- [`src/components/RunSummary.tsx`](dashboard/src/components/RunSummary.tsx),
  [`RunResultsTable.tsx`](dashboard/src/components/RunResultsTable.tsx),
  [`RunHistory.tsx`](dashboard/src/components/RunHistory.tsx) — counts, per-test rows,
  and a clickable list of past runs (refetched whenever the active run finishes).

Run history lives only in the server's in-memory store — refreshing the dashboard after
a server restart shows an empty history, by design (see "Why no shared package" below;
this first version deliberately skips persistence).

## Data flow, end to end

1. Client (dashboard or `curl`) calls `POST /api/runs`.
2. `store.ts` creates a `RunRecord` (`status: 'running'`) and returns its `id`.
3. `runner.ts` spawns Playwright against the live GSC site from `playwright/`.
4. On exit, `runner.ts` reads `playwright/test-results/results.json`, flattens it via
   `report.ts`, and calls `updateRun(id, { status: 'completed', tests, summary })`
   (or `status: 'errored'` on failure).
5. Client polls `GET /api/runs/:id` until `status` is no longer `running`.

## Why no shared package

`server/` and `playwright/` are deliberately decoupled: the server treats the e2e
suite as an external CLI tool (`npx playwright test` + a JSON file on disk), not an
imported module. This keeps the e2e suite runnable/committable independently and
means the server doesn't need Playwright as a dependency of its own.
