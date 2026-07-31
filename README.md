# QA_TEST

End-to-end test automation for the GSC (gsc.com.my) cinema booking flow, plus a
server and dashboard for triggering runs and viewing results.

Three independent npm projects, each with its own `package.json`:

| Path | What it is |
|---|---|
| [`playwright/`](playwright) | Playwright e2e suite driving the live GSC booking app |
| [`server/`](server) | Express + TypeScript REST API that spawns Playwright runs and serves their results |
| [`dashboard/`](dashboard) | React + Vite frontend — a "Run Tests" button and a live results view for the server API |

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the three fit together.

## Requirements

- Node.js (a version compatible with `@playwright/test@^1.50`, `vite@^5`, `typescript@^5.5`)
- npm

## Installation

Each project is installed independently:

```bash
# e2e suite
cd playwright
npm install
npx playwright install chromium   # downloads the Chromium browser binary

# server
cd ../server
npm install

# dashboard
cd ../dashboard
npm install
```

## Running things

### E2E suite (`playwright/`)

```bash
cd playwright
npm test              # runs the suite: 30 pass, 9 skip (auth-gated)
npm run test:headed   # watch it drive a real browser
npm run test:ui       # interactive UI mode
npm run report        # open the last HTML report
```

This hits GSC's **live production site** — see [playwright/README.md](playwright/README.md)
for the safety guards (payment-gateway blocking, single worker, no scheduling) before
running it. To also run the login-gated funnel specs:

```bash
GSC_MOBILE=1XXXXXXXX GSC_PASSWORD=... npx playwright test
```

### Server (`server/`)

```bash
cd server
npm run dev     # tsx watch — dev server on http://localhost:4000
npm test        # vitest
npm run build   # tsc -> dist/
npm start       # run the built server (after npm run build)
```

`PORT` overrides the listen port (default `4000`).

Endpoints:

| Method & path | Purpose |
|---|---|
| `GET /api/health` | Liveness check |
| `POST /api/runs` | Start a Playwright run (409 if one is already in progress) |
| `GET /api/runs` | List all runs, newest first |
| `GET /api/runs/:id` | Get one run's status/results (404 if unknown) |

A run spawns `npx playwright test` inside `playwright/`, then parses
`playwright/test-results/results.json` into the run record once the process exits.

### Dashboard (`dashboard/`)

```bash
cd dashboard
npm run dev   # Vite dev server; proxies /api to http://localhost:4000
```

Run the server first (`npm run dev` in `server/`) so the proxy has something to hit,
then open the URL Vite prints. The page is a single view:

- **"Run Tests"** button — starts a run via `POST /api/runs`. Disabled while a run is
  in progress; the button itself doesn't allow a second run to start, and the API
  independently rejects concurrent runs with `409`.
- **Result toast** — pops up for a few seconds once the run finishes, showing the
  pass/fail counts (or the error, if the run itself failed to execute).
- **Summary + results table** — pass/passed/failed/skipped counts, then a per-test
  row (title, file, status, duration) once results are in.
- **History** — past runs, newest first; click one to view its results again.

Only one run can be in flight at a time, by design — the e2e suite it triggers is
`workers: 1` against a real third-party production site, so nothing in this stack
adds parallelism or auto-scheduling on top of a manual button click.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — how the three projects fit together
- [playwright/README.md](playwright/README.md) — e2e suite details: safety guards, skipped specs, gotchas against the live GSC site
- [docs/plan.md](docs/plan.md) — the original test-plan and execution log for the e2e suite
