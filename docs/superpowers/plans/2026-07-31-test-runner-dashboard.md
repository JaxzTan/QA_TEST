# Test Runner Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the QA_TEST repo a React dashboard that can trigger the existing Playwright e2e suite on demand and pop up the pass/fail results once the run finishes.

**Architecture:** A browser cannot spawn a Playwright process, so a small Node/Express backend (`server/`) sits between the dashboard and the Playwright CLI. The dashboard (`dashboard/`, React + Vite + TypeScript) calls `POST /api/runs` to start a run, then polls `GET /api/runs/:id` until it completes. The backend spawns `npx playwright test` inside the existing `playwright/` folder, reads the JSON report Playwright writes to disk, and stores the parsed result in memory for the dashboard to fetch.

**Tech Stack:** TypeScript throughout. Backend: Express, Vitest, Supertest. Frontend: React 18, Vite, Vitest, React Testing Library.

## Global Constraints

- `playwright/` stays a self-contained folder with its own `package.json` (established prior decision — don't fold it into a monorepo/workspace). `server/` and `dashboard/` follow the same self-contained-folder pattern, each with their own `package.json`.
- The Playwright suite targets a real third-party production site (`epaymentwebapp.gsc.com.my`) and is deliberately `fullyParallel: false, workers: 1` — "stay polite, never parallelise, never schedule." The backend must only ever allow one run in flight at a time (reject a second trigger with `409`), and nothing in this plan may add auto-scheduling/polling-triggered runs — only a manual button click starts a run.
- TypeScript everywhere, matching the existing `playwright/tests/*.spec.ts` convention.
- Test runner is Vitest for both `server/` and `dashboard/` (native TS/ESM support, one tool instead of two).
- Log conversation keypoints to `docs/record_conversation.md` per existing repo convention (see Task 10).

---

### Task 1: Add a JSON reporter to the Playwright config

**Files:**
- Modify: `playwright/playwright.config.ts`

**Interfaces:**
- Produces: a `test-results/results.json` file (Playwright's built-in JSON reporter format) after every `npx playwright test` run in `playwright/`. This file is what Task 4's runner reads.

- [ ] **Step 1: Add the json reporter alongside the existing html/list reporters**

In `playwright/playwright.config.ts`, replace:

```ts
  reporter: [['html', { outputFolder: 'playwright-report', open: 'never' }], ['list']],
```

with:

```ts
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['list'],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
```

- [ ] **Step 2: Run the suite and verify the JSON file is produced**

Run:
```bash
cd playwright && npx playwright test
```

Then verify the file is valid JSON:
```bash
node -e "JSON.parse(require('fs').readFileSync('test-results/results.json', 'utf8')); console.log('valid json')"
```
Expected: prints `valid json`. (`test-results/` is already gitignored, so nothing new needs to be excluded.)

- [ ] **Step 3: Commit**

```bash
git add playwright/playwright.config.ts
git commit -m "test: emit a JSON report from the Playwright suite"
```

---

### Task 2: Scaffold the backend server with a health check

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/src/app.ts`
- Create: `server/src/index.ts`
- Test: `server/test/health.test.ts`
- Modify: `.gitignore` (repo root)

**Interfaces:**
- Produces: `createApp(): express.Express` (exported from `server/src/app.ts`) — every later server task imports this to mount routes and to write tests against, without needing a real listening port.

- [ ] **Step 1: Create `server/package.json`**

```json
{
  "name": "qa-test-server",
  "version": "0.1.0",
  "private": true,
  "type": "commonjs",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p .",
    "start": "node dist/index.js",
    "test": "vitest run"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "express": "^4.19.2"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^4.17.21",
    "@types/node": "^20.14.0",
    "@types/supertest": "^6.0.2",
    "supertest": "^7.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Create `server/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "lib": ["ES2022"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Add `dist/` to the root `.gitignore`**

Append a line to `/Users/jaxztan/Documents/side_projects/QA_TEST/.gitignore`:
```
dist/
```

- [ ] **Step 4: Install dependencies**

```bash
cd server && npm install
```

- [ ] **Step 5: Write the failing test**

`server/test/health.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('GET /api/health', () => {
  it('returns status ok', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
```

- [ ] **Step 6: Run the test and verify it fails**

Run: `cd server && npm test`
Expected: FAIL — `Cannot find module '../src/app'`

- [ ] **Step 7: Implement `server/src/app.ts`**

```ts
import express from 'express';
import cors from 'cors';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
```

- [ ] **Step 8: Implement `server/src/index.ts`**

```ts
import { createApp } from './app';

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

const app = createApp();
app.listen(PORT, () => {
  console.log(`QA_TEST server listening on http://localhost:${PORT}`);
});
```

- [ ] **Step 9: Run the test and verify it passes**

Run: `cd server && npm test`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add server/package.json server/tsconfig.json server/src/app.ts server/src/index.ts server/test/health.test.ts .gitignore
git commit -m "feat(server): scaffold Express app with a health check"
```

---

### Task 3: Shared types and an in-memory run store

**Files:**
- Create: `server/src/types.ts`
- Create: `server/src/store.ts`
- Test: `server/test/store.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - Types `RunStatus`, `TestResult`, `RunSummary`, `RunRecord` from `server/src/types.ts`.
  - `createRun(): RunRecord`, `updateRun(id: string, patch: Partial<RunRecord>): RunRecord`, `getRun(id: string): RunRecord | undefined`, `listRuns(): RunRecord[]`, `hasActiveRun(): boolean`, `resetStore(): void` from `server/src/store.ts` — used by Task 4's runner and Task 5's routes.

- [ ] **Step 1: Write the failing test**

`server/test/store.test.ts`:
```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createRun, updateRun, getRun, listRuns, hasActiveRun, resetStore } from '../src/store';

describe('run store', () => {
  beforeEach(() => {
    resetStore();
  });

  it('creates a run with running status', () => {
    const run = createRun();
    expect(run.status).toBe('running');
    expect(getRun(run.id)).toEqual(run);
  });

  it('updates a run and merges fields', () => {
    const run = createRun();
    const updated = updateRun(run.id, {
      status: 'completed',
      summary: { total: 1, passed: 1, failed: 0, skipped: 0 },
    });
    expect(updated.status).toBe('completed');
    expect(updated.summary?.passed).toBe(1);
  });

  it('lists all created runs', () => {
    const first = createRun();
    const second = createRun();
    const ids = listRuns().map((r) => r.id);
    expect(ids).toContain(first.id);
    expect(ids).toContain(second.id);
    expect(ids).toHaveLength(2);
  });

  it('reports an active run while one is running', () => {
    expect(hasActiveRun()).toBe(false);
    const run = createRun();
    expect(hasActiveRun()).toBe(true);
    updateRun(run.id, { status: 'completed' });
    expect(hasActiveRun()).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `cd server && npm test`
Expected: FAIL — `Cannot find module '../src/store'`

- [ ] **Step 3: Implement `server/src/types.ts`**

```ts
export type RunStatus = 'running' | 'completed' | 'errored';

export interface TestResult {
  title: string;
  file: string;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut' | 'interrupted';
  duration: number;
  error?: string;
}

export interface RunSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
}

export interface RunRecord {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  summary?: RunSummary;
  tests?: TestResult[];
  errorMessage?: string;
}
```

- [ ] **Step 4: Implement `server/src/store.ts`**

```ts
import { randomUUID } from 'crypto';
import { RunRecord } from './types';

const runs = new Map<string, RunRecord>();

export function createRun(): RunRecord {
  const run: RunRecord = {
    id: randomUUID(),
    status: 'running',
    startedAt: new Date().toISOString(),
  };
  runs.set(run.id, run);
  return run;
}

export function updateRun(id: string, patch: Partial<RunRecord>): RunRecord {
  const existing = runs.get(id);
  if (!existing) {
    throw new Error(`Run ${id} not found`);
  }
  const updated = { ...existing, ...patch };
  runs.set(id, updated);
  return updated;
}

export function getRun(id: string): RunRecord | undefined {
  return runs.get(id);
}

export function listRuns(): RunRecord[] {
  return Array.from(runs.values()).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function hasActiveRun(): boolean {
  return Array.from(runs.values()).some((run) => run.status === 'running');
}

export function resetStore(): void {
  runs.clear();
}
```

- [ ] **Step 5: Run the test and verify it passes**

Run: `cd server && npm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add server/src/types.ts server/src/store.ts server/test/store.test.ts
git commit -m "feat(server): add run types and an in-memory run store"
```

---

### Task 4: Playwright report flattening and the run spawner

**Files:**
- Create: `server/src/report.ts`
- Create: `server/src/runner.ts`
- Test: `server/test/report.test.ts`
- Test: `server/test/runner.test.ts`

**Interfaces:**
- Consumes: `TestResult`, `RunSummary` from `./types`; `updateRun` from `./store`.
- Produces:
  - `flattenReport(report: PlaywrightJsonReport): { tests: TestResult[]; summary: RunSummary }` from `server/src/report.ts`.
  - `runPlaywrightTests(runId: string): void` from `server/src/runner.ts` — fire-and-forget; updates the store when the spawned process exits. Used by Task 5's `POST /api/runs` route.

- [ ] **Step 1: Write the failing test for `flattenReport`**

`server/test/report.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { flattenReport } from '../src/report';

describe('flattenReport', () => {
  it('flattens nested suites into a flat test list with a summary', () => {
    const report = {
      suites: [
        {
          title: 'root',
          file: 'now-showing.spec.ts',
          specs: [
            { title: 'shows now-showing movies', tests: [{ results: [{ status: 'passed', duration: 120 }] }] },
          ],
          suites: [
            {
              title: 'nested',
              specs: [
                {
                  title: 'filters by language',
                  tests: [{ results: [{ status: 'failed', duration: 340, error: { message: 'boom' } }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const { tests, summary } = flattenReport(report as any);

    expect(tests).toEqual([
      { title: 'shows now-showing movies', file: 'now-showing.spec.ts', status: 'passed', duration: 120, error: undefined },
      { title: 'filters by language', file: 'now-showing.spec.ts', status: 'failed', duration: 340, error: 'boom' },
    ]);
    expect(summary).toEqual({ total: 2, passed: 1, failed: 1, skipped: 0 });
  });

  it('takes the last result for a retried test', () => {
    const report = {
      suites: [
        {
          title: 'root',
          file: 'flaky.spec.ts',
          specs: [
            {
              title: 'retries then passes',
              tests: [{ results: [{ status: 'failed', duration: 100 }, { status: 'passed', duration: 90 }] }],
            },
          ],
        },
      ],
    };

    const { tests, summary } = flattenReport(report as any);

    expect(tests[0].status).toBe('passed');
    expect(summary).toEqual({ total: 1, passed: 1, failed: 0, skipped: 0 });
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `cd server && npm test`
Expected: FAIL — `Cannot find module '../src/report'`

- [ ] **Step 3: Implement `server/src/report.ts`**

```ts
import { RunSummary, TestResult } from './types';

interface PlaywrightJsonResult {
  status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
  duration: number;
  error?: { message?: string };
}

interface PlaywrightJsonTest {
  results: PlaywrightJsonResult[];
}

interface PlaywrightJsonSpec {
  title: string;
  tests: PlaywrightJsonTest[];
}

interface PlaywrightJsonSuite {
  title: string;
  file?: string;
  specs?: PlaywrightJsonSpec[];
  suites?: PlaywrightJsonSuite[];
}

export interface PlaywrightJsonReport {
  suites: PlaywrightJsonSuite[];
}

export function flattenReport(report: PlaywrightJsonReport): { tests: TestResult[]; summary: RunSummary } {
  const tests: TestResult[] = [];

  function walk(suite: PlaywrightJsonSuite, inheritedFile: string) {
    const suiteFile = suite.file ?? inheritedFile;
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const lastResult = test.results[test.results.length - 1];
        tests.push({
          title: spec.title,
          file: suiteFile,
          status: lastResult.status,
          duration: lastResult.duration,
          error: lastResult.error?.message,
        });
      }
    }
    for (const nested of suite.suites ?? []) {
      walk(nested, suiteFile);
    }
  }

  for (const suite of report.suites) {
    walk(suite, suite.file ?? '');
  }

  const summary: RunSummary = {
    total: tests.length,
    passed: tests.filter((t) => t.status === 'passed').length,
    failed: tests.filter((t) => t.status === 'failed' || t.status === 'timedOut' || t.status === 'interrupted').length,
    skipped: tests.filter((t) => t.status === 'skipped').length,
  };

  return { tests, summary };
}
```

- [ ] **Step 4: Run the test and verify it passes**

Run: `cd server && npm test`
Expected: PASS (both `report.test.ts` cases)

- [ ] **Step 5: Write the failing test for `runPlaywrightTests`**

`server/test/runner.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';

const spawnMock = vi.fn();
vi.mock('child_process', () => ({ spawn: (...args: unknown[]) => spawnMock(...args) }));

const existsSyncMock = vi.fn();
const readFileSyncMock = vi.fn();
const rmSyncMock = vi.fn();
vi.mock('fs', () => ({
  existsSync: (...args: unknown[]) => existsSyncMock(...args),
  readFileSync: (...args: unknown[]) => readFileSyncMock(...args),
  rmSync: (...args: unknown[]) => rmSyncMock(...args),
}));

import { createRun, getRun, resetStore } from '../src/store';
import { runPlaywrightTests } from '../src/runner';

function fakeChildProcess() {
  const child = new EventEmitter() as EventEmitter & { stderr: EventEmitter };
  child.stderr = new EventEmitter();
  return child;
}

describe('runPlaywrightTests', () => {
  beforeEach(() => {
    resetStore();
    spawnMock.mockReset();
    existsSyncMock.mockReset();
    readFileSyncMock.mockReset();
    rmSyncMock.mockReset();
  });

  it('marks the run completed with parsed results when the report file exists', () => {
    const run = createRun();
    const child = fakeChildProcess();
    spawnMock.mockReturnValue(child);
    existsSyncMock.mockReturnValue(true);
    readFileSyncMock.mockReturnValue(
      JSON.stringify({
        suites: [
          {
            title: 'root',
            file: 'smoke.spec.ts',
            specs: [{ title: 'runs', tests: [{ results: [{ status: 'passed', duration: 10 }] }] }],
          },
        ],
      })
    );

    runPlaywrightTests(run.id);
    child.emit('close', 0);

    const updated = getRun(run.id);
    expect(updated?.status).toBe('completed');
    expect(updated?.summary).toEqual({ total: 1, passed: 1, failed: 0, skipped: 0 });
  });

  it('marks the run errored when no report file is produced', () => {
    const run = createRun();
    const child = fakeChildProcess();
    spawnMock.mockReturnValue(child);
    existsSyncMock.mockReturnValue(false);

    runPlaywrightTests(run.id);
    child.stderr.emit('data', Buffer.from('boom'));
    child.emit('close', 1);

    const updated = getRun(run.id);
    expect(updated?.status).toBe('errored');
    expect(updated?.errorMessage).toBe('boom');
  });
});
```

- [ ] **Step 6: Run the test and verify it fails**

Run: `cd server && npm test`
Expected: FAIL — `Cannot find module '../src/runner'`

- [ ] **Step 7: Implement `server/src/runner.ts`**

```ts
import { spawn } from 'child_process';
import { existsSync, readFileSync, rmSync } from 'fs';
import path from 'path';
import { flattenReport, PlaywrightJsonReport } from './report';
import { updateRun } from './store';

const PLAYWRIGHT_DIR = path.resolve(__dirname, '..', '..', 'playwright');
const RESULTS_FILE = path.join(PLAYWRIGHT_DIR, 'test-results', 'results.json');

export function runPlaywrightTests(runId: string): void {
  rmSync(RESULTS_FILE, { force: true });

  const child = spawn('npx', ['playwright', 'test'], {
    cwd: PLAYWRIGHT_DIR,
    shell: true,
  });

  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  child.on('close', () => {
    if (!existsSync(RESULTS_FILE)) {
      updateRun(runId, {
        status: 'errored',
        finishedAt: new Date().toISOString(),
        errorMessage: stderr || 'Playwright did not produce a results file',
      });
      return;
    }

    try {
      const report = JSON.parse(readFileSync(RESULTS_FILE, 'utf8')) as PlaywrightJsonReport;
      const { tests, summary } = flattenReport(report);
      updateRun(runId, {
        status: 'completed',
        finishedAt: new Date().toISOString(),
        tests,
        summary,
      });
    } catch (err) {
      updateRun(runId, {
        status: 'errored',
        finishedAt: new Date().toISOString(),
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  });
}
```

- [ ] **Step 8: Run the test and verify it passes**

Run: `cd server && npm test`
Expected: PASS (all `report.test.ts` and `runner.test.ts` cases)

- [ ] **Step 9: Commit**

```bash
git add server/src/report.ts server/src/runner.ts server/test/report.test.ts server/test/runner.test.ts
git commit -m "feat(server): flatten Playwright JSON reports and spawn test runs"
```

---

### Task 5: API routes wired to the store and runner

**Files:**
- Create: `server/src/routes/runs.ts`
- Modify: `server/src/app.ts`
- Test: `server/test/routes.test.ts`

**Interfaces:**
- Consumes: `createRun`, `getRun`, `listRuns`, `hasActiveRun` from `../store`; `runPlaywrightTests` from `../runner`.
- Produces: an Express router mounted at `/api/runs`:
  - `POST /api/runs` → `201 { id: string }` or `409 { error: string }` if a run is already in progress.
  - `GET /api/runs/:id` → `200 RunRecord` or `404 { error: string }`.
  - `GET /api/runs` → `200 RunRecord[]`.

  This is the contract Task 7's dashboard API client (`triggerRun`, `getRun`, `listRuns`) talks to.

- [ ] **Step 1: Write the failing test**

`server/test/routes.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/runner', () => ({ runPlaywrightTests: vi.fn() }));

import { createApp } from '../src/app';
import { resetStore } from '../src/store';

describe('runs API', () => {
  beforeEach(() => {
    resetStore();
  });

  it('starts a run and returns its id', async () => {
    const app = createApp();
    const res = await request(app).post('/api/runs');
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf('string');
  });

  it('rejects a second run while one is in progress', async () => {
    const app = createApp();
    await request(app).post('/api/runs');
    const res = await request(app).post('/api/runs');
    expect(res.status).toBe(409);
  });

  it('returns 404 for an unknown run id', async () => {
    const app = createApp();
    const res = await request(app).get('/api/runs/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('lists runs after creating one', async () => {
    const app = createApp();
    const created = await request(app).post('/api/runs');
    const res = await request(app).get('/api/runs');
    expect(res.status).toBe(200);
    expect(res.body.map((r: { id: string }) => r.id)).toContain(created.body.id);
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `cd server && npm test`
Expected: FAIL — routes return 404 (nothing mounted at `/api/runs` yet)

- [ ] **Step 3: Implement `server/src/routes/runs.ts`**

```ts
import { Router } from 'express';
import { createRun, getRun, listRuns, hasActiveRun } from '../store';
import { runPlaywrightTests } from '../runner';

export const runsRouter = Router();

runsRouter.post('/', (_req, res) => {
  if (hasActiveRun()) {
    return res.status(409).json({ error: 'A run is already in progress' });
  }

  const run = createRun();
  runPlaywrightTests(run.id);
  res.status(201).json({ id: run.id });
});

runsRouter.get('/:id', (req, res) => {
  const run = getRun(req.params.id);
  if (!run) {
    return res.status(404).json({ error: 'Run not found' });
  }
  res.json(run);
});

runsRouter.get('/', (_req, res) => {
  res.json(listRuns());
});
```

- [ ] **Step 4: Mount the router in `server/src/app.ts`**

Add the import and mount call:
```ts
import { runsRouter } from './routes/runs';
```
```ts
  app.use('/api/runs', runsRouter);
```
(placed after `app.use(express.json())` and before the `return app;` line)

- [ ] **Step 5: Run the test and verify it passes**

Run: `cd server && npm test`
Expected: PASS (all `routes.test.ts` cases, plus the existing `health.test.ts`, `store.test.ts`, `report.test.ts`, `runner.test.ts`)

- [ ] **Step 6: Commit**

```bash
git add server/src/routes/runs.ts server/src/app.ts server/test/routes.test.ts
git commit -m "feat(server): add REST API for triggering and reading test runs"
```

---

### Task 6: Scaffold the React dashboard

**Files:**
- Create: `dashboard/package.json`
- Create: `dashboard/vite.config.ts`
- Create: `dashboard/tsconfig.json`
- Create: `dashboard/index.html`
- Create: `dashboard/src/setupTests.ts`
- Create: `dashboard/src/main.tsx`
- Create: `dashboard/src/App.tsx`
- Test: `dashboard/test/App.test.tsx`

**Interfaces:**
- Produces: a working Vite dev server rendering `<App />` at `dashboard/src/App.tsx`, which Task 9 rewrites to the full dashboard. Dev server proxies `/api/*` to `http://localhost:4000` (the Task 2 server).

- [ ] **Step 1: Create `dashboard/package.json`**

```json
{
  "name": "qa-test-dashboard",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.4.8",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^18.3.3",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.1",
    "jsdom": "^24.1.1",
    "typescript": "^5.5.0",
    "vite": "^5.4.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Create `dashboard/vite.config.ts`**

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
  },
});
```

- [ ] **Step 3: Create `dashboard/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "isolatedModules": true
  },
  "include": ["src", "test"]
}
```

- [ ] **Step 4: Create `dashboard/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>QA_TEST Dashboard</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 5: Create `dashboard/src/setupTests.ts`**

```ts
import '@testing-library/jest-dom/vitest';
```

- [ ] **Step 6: Create `dashboard/src/main.tsx`**

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 7: Install dependencies**

```bash
cd dashboard && npm install
```

- [ ] **Step 8: Write the failing test**

`dashboard/test/App.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App';

describe('App', () => {
  it('renders the dashboard heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'QA_TEST Dashboard' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 9: Run the test and verify it fails**

Run: `cd dashboard && npm test`
Expected: FAIL — `Cannot find module '../src/App'`

- [ ] **Step 10: Implement `dashboard/src/App.tsx`**

```tsx
export default function App() {
  return (
    <main>
      <h1>QA_TEST Dashboard</h1>
    </main>
  );
}
```

- [ ] **Step 11: Run the test and verify it passes**

Run: `cd dashboard && npm test`
Expected: PASS

- [ ] **Step 12: Commit**

```bash
git add dashboard/package.json dashboard/vite.config.ts dashboard/tsconfig.json dashboard/index.html dashboard/src/setupTests.ts dashboard/src/main.tsx dashboard/src/App.tsx dashboard/test/App.test.tsx
git commit -m "feat(dashboard): scaffold React + Vite dashboard shell"
```

---

### Task 7: Dashboard API client and polling hook

**Files:**
- Create: `dashboard/src/types.ts`
- Create: `dashboard/src/api/runs.ts`
- Create: `dashboard/src/hooks/usePollRun.ts`
- Test: `dashboard/test/usePollRun.test.ts`

**Interfaces:**
- Consumes: none new (mirrors the server's `RunRecord`/`TestResult`/`RunSummary` shape from Task 3, and the `/api/runs` contract from Task 5).
- Produces:
  - `triggerRun(): Promise<{ id: string }>`, `getRun(id: string): Promise<RunRecord>`, `listRuns(): Promise<RunRecord[]>` from `dashboard/src/api/runs.ts`.
  - `usePollRun(runId: string | null): { run: RunRecord | null; error: string | null }` from `dashboard/src/hooks/usePollRun.ts` — polls every 2s while `run.status === 'running'`. Used by Task 8/9 components.

- [ ] **Step 1: Create `dashboard/src/types.ts`**

```ts
export type RunStatus = 'running' | 'completed' | 'errored';

export interface TestResult {
  title: string;
  file: string;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut' | 'interrupted';
  duration: number;
  error?: string;
}

export interface RunSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
}

export interface RunRecord {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  summary?: RunSummary;
  tests?: TestResult[];
  errorMessage?: string;
}
```

- [ ] **Step 2: Create `dashboard/src/api/runs.ts`**

```ts
import { RunRecord } from '../types';

export async function triggerRun(): Promise<{ id: string }> {
  const res = await fetch('/api/runs', { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? 'Failed to start run');
  }
  return res.json();
}

export async function getRun(id: string): Promise<RunRecord> {
  const res = await fetch(`/api/runs/${id}`);
  if (!res.ok) {
    throw new Error('Failed to fetch run');
  }
  return res.json();
}

export async function listRuns(): Promise<RunRecord[]> {
  const res = await fetch('/api/runs');
  if (!res.ok) {
    throw new Error('Failed to fetch runs');
  }
  return res.json();
}
```

- [ ] **Step 3: Write the failing test for the polling hook**

`dashboard/test/usePollRun.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { usePollRun } from '../src/hooks/usePollRun';
import * as api from '../src/api/runs';

describe('usePollRun', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns null when no run id is given', () => {
    const { result } = renderHook(() => usePollRun(null));
    expect(result.current.run).toBeNull();
  });

  it('fetches the run and stops polling once completed', async () => {
    const getRunSpy = vi.spyOn(api, 'getRun').mockResolvedValue({
      id: 'run-1',
      status: 'completed',
      startedAt: new Date().toISOString(),
      summary: { total: 1, passed: 1, failed: 0, skipped: 0 },
    });

    const { result } = renderHook(() => usePollRun('run-1'));

    await waitFor(() => expect(result.current.run?.status).toBe('completed'));
    expect(getRunSpy).toHaveBeenCalledWith('run-1');
  });

  it('surfaces fetch errors', async () => {
    vi.spyOn(api, 'getRun').mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => usePollRun('run-1'));

    await waitFor(() => expect(result.current.error).toBe('network down'));
  });
});
```

- [ ] **Step 4: Run the test and verify it fails**

Run: `cd dashboard && npm test`
Expected: FAIL — `Cannot find module '../src/hooks/usePollRun'`

- [ ] **Step 5: Implement `dashboard/src/hooks/usePollRun.ts`**

```ts
import { useEffect, useState } from 'react';
import { getRun } from '../api/runs';
import { RunRecord } from '../types';

const POLL_INTERVAL_MS = 2000;

export function usePollRun(runId: string | null) {
  const [run, setRun] = useState<RunRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) {
      setRun(null);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const latest = await getRun(runId as string);
        if (cancelled) return;
        setRun(latest);
        setError(null);
        if (latest.status === 'running') {
          timer = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    poll();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [runId]);

  return { run, error };
}
```

- [ ] **Step 6: Run the test and verify it passes**

Run: `cd dashboard && npm test`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add dashboard/src/types.ts dashboard/src/api/runs.ts dashboard/src/hooks/usePollRun.ts dashboard/test/usePollRun.test.ts
git commit -m "feat(dashboard): add runs API client and polling hook"
```

---

### Task 8: Trigger button and pop-out result toast

**Files:**
- Create: `dashboard/src/components/RunTrigger.tsx`
- Create: `dashboard/src/components/RunToast.tsx`
- Test: `dashboard/test/RunTrigger.test.tsx`
- Test: `dashboard/test/RunToast.test.tsx`

**Interfaces:**
- Consumes: `triggerRun` from `../api/runs`; `RunRecord` from `../types`.
- Produces: `<RunTrigger onStarted={(runId: string) => void} disabled?: boolean />` and `<RunToast run={RunRecord | null} />` — both consumed by `App.tsx` in Task 9.

- [ ] **Step 1: Write the failing test for `RunTrigger`**

`dashboard/test/RunTrigger.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RunTrigger from '../src/components/RunTrigger';
import * as api from '../src/api/runs';

describe('RunTrigger', () => {
  it('calls onStarted with the new run id after a successful trigger', async () => {
    vi.spyOn(api, 'triggerRun').mockResolvedValue({ id: 'run-42' });
    const onStarted = vi.fn();

    render(<RunTrigger onStarted={onStarted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Run Tests' }));

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('run-42'));
  });

  it('shows an error message when triggering fails', async () => {
    vi.spyOn(api, 'triggerRun').mockRejectedValue(new Error('A run is already in progress'));

    render(<RunTrigger onStarted={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Run Tests' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('A run is already in progress'));
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `cd dashboard && npm test`
Expected: FAIL — `Cannot find module '../src/components/RunTrigger'`

- [ ] **Step 3: Implement `dashboard/src/components/RunTrigger.tsx`**

```tsx
import { useState } from 'react';
import { triggerRun } from '../api/runs';

interface RunTriggerProps {
  onStarted: (runId: string) => void;
  disabled?: boolean;
}

export default function RunTrigger({ onStarted, disabled }: RunTriggerProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    try {
      const { id } = await triggerRun();
      onStarted(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button onClick={handleClick} disabled={disabled || pending}>
        {pending ? 'Starting…' : 'Run Tests'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
```

- [ ] **Step 4: Run the test and verify it passes**

Run: `cd dashboard && npm test`
Expected: PASS (`RunTrigger.test.tsx`)

- [ ] **Step 5: Write the failing test for `RunToast`**

`dashboard/test/RunToast.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RunToast from '../src/components/RunToast';

describe('RunToast', () => {
  it('renders nothing while a run is in progress', () => {
    render(<RunToast run={{ id: 'r1', status: 'running', startedAt: new Date().toISOString() }} />);
    expect(screen.queryByTestId('run-toast')).not.toBeInTheDocument();
  });

  it('pops out a summary message once the run completes', () => {
    render(
      <RunToast
        run={{
          id: 'r1',
          status: 'completed',
          startedAt: new Date().toISOString(),
          summary: { total: 3, passed: 2, failed: 1, skipped: 0 },
        }}
      />
    );
    expect(screen.getByTestId('run-toast')).toHaveTextContent('2 passed, 1 failed');
  });
});
```

- [ ] **Step 6: Run the test and verify it fails**

Run: `cd dashboard && npm test`
Expected: FAIL — `Cannot find module '../src/components/RunToast'`

- [ ] **Step 7: Implement `dashboard/src/components/RunToast.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { RunRecord } from '../types';

interface RunToastProps {
  run: RunRecord | null;
}

export default function RunToast({ run }: RunToastProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (run && run.status !== 'running') {
      setVisible(true);
      const timer = setTimeout(() => setVisible(false), 6000);
      return () => clearTimeout(timer);
    }
    setVisible(false);
  }, [run?.status, run?.id]);

  if (!run || !visible || run.status === 'running') {
    return null;
  }

  const message =
    run.status === 'completed'
      ? `Run finished: ${run.summary?.passed ?? 0} passed, ${run.summary?.failed ?? 0} failed`
      : `Run errored: ${run.errorMessage ?? 'unknown error'}`;

  return (
    <div role="status" data-testid="run-toast">
      {message}
    </div>
  );
}
```

- [ ] **Step 8: Run the test and verify it passes**

Run: `cd dashboard && npm test`
Expected: PASS (`RunToast.test.tsx`)

- [ ] **Step 9: Commit**

```bash
git add dashboard/src/components/RunTrigger.tsx dashboard/src/components/RunToast.tsx dashboard/test/RunTrigger.test.tsx dashboard/test/RunToast.test.tsx
git commit -m "feat(dashboard): add run trigger button and pop-out result toast"
```

---

### Task 9: Results summary, results table, run history, and wiring

**Files:**
- Create: `dashboard/src/components/RunSummary.tsx`
- Create: `dashboard/src/components/RunResultsTable.tsx`
- Create: `dashboard/src/components/RunHistory.tsx`
- Modify: `dashboard/src/App.tsx`
- Test: `dashboard/test/RunSummary.test.tsx`
- Test: `dashboard/test/RunResultsTable.test.tsx`
- Modify: `dashboard/test/App.test.tsx`

**Interfaces:**
- Consumes: `RunRecord`, `TestResult` from `../types`; `usePollRun` from `../hooks/usePollRun`; `listRuns` from `../api/runs`; `RunTrigger`, `RunToast` from Task 8.
- Produces: the fully wired dashboard page in `App.tsx`.

- [ ] **Step 1: Write the failing test for `RunSummary`**

`dashboard/test/RunSummary.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RunSummary from '../src/components/RunSummary';

describe('RunSummary', () => {
  it('shows a placeholder when no run has been selected', () => {
    render(<RunSummary run={null} />);
    expect(screen.getByText('No run selected yet.')).toBeInTheDocument();
  });

  it('renders pass/fail counts for a completed run', () => {
    render(
      <RunSummary
        run={{
          id: 'r1',
          status: 'completed',
          startedAt: new Date().toISOString(),
          summary: { total: 5, passed: 4, failed: 1, skipped: 0 },
        }}
      />
    );
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test, verify it fails, then implement `dashboard/src/components/RunSummary.tsx`**

Run: `cd dashboard && npm test` → expect FAIL (`Cannot find module '../src/components/RunSummary'`)

```tsx
import { RunRecord } from '../types';

interface RunSummaryProps {
  run: RunRecord | null;
}

export default function RunSummary({ run }: RunSummaryProps) {
  if (!run) {
    return <p>No run selected yet.</p>;
  }

  if (run.status === 'running') {
    return <p>Run in progress…</p>;
  }

  if (run.status === 'errored') {
    return <p role="alert">Run errored: {run.errorMessage}</p>;
  }

  const { total = 0, passed = 0, failed = 0, skipped = 0 } = run.summary ?? {};

  return (
    <dl>
      <dt>Total</dt>
      <dd>{total}</dd>
      <dt>Passed</dt>
      <dd>{passed}</dd>
      <dt>Failed</dt>
      <dd>{failed}</dd>
      <dt>Skipped</dt>
      <dd>{skipped}</dd>
    </dl>
  );
}
```

Run: `cd dashboard && npm test` → expect PASS

- [ ] **Step 3: Write the failing test for `RunResultsTable`**

`dashboard/test/RunResultsTable.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RunResultsTable from '../src/components/RunResultsTable';

describe('RunResultsTable', () => {
  it('renders nothing when there are no tests', () => {
    const { container } = render(<RunResultsTable tests={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a row per test result', () => {
    render(
      <RunResultsTable
        tests={[{ title: 'shows now-showing movies', file: 'now-showing.spec.ts', status: 'passed', duration: 120 }]}
      />
    );
    expect(screen.getByText('shows now-showing movies')).toBeInTheDocument();
    expect(screen.getByText('passed')).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Run the test, verify it fails, then implement `dashboard/src/components/RunResultsTable.tsx`**

Run: `cd dashboard && npm test` → expect FAIL (`Cannot find module '../src/components/RunResultsTable'`)

```tsx
import { TestResult } from '../types';

interface RunResultsTableProps {
  tests: TestResult[] | undefined;
}

export default function RunResultsTable({ tests }: RunResultsTableProps) {
  if (!tests || tests.length === 0) {
    return null;
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Test</th>
          <th>File</th>
          <th>Status</th>
          <th>Duration (ms)</th>
        </tr>
      </thead>
      <tbody>
        {tests.map((test) => (
          <tr key={`${test.file}:${test.title}`}>
            <td>{test.title}</td>
            <td>{test.file}</td>
            <td>{test.status}</td>
            <td>{test.duration}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

Run: `cd dashboard && npm test` → expect PASS

- [ ] **Step 5: Implement `dashboard/src/components/RunHistory.tsx`**

(No dedicated unit test — it's exercised through `App.test.tsx` below; its two dependencies, `listRuns` and rendering, are already covered by `usePollRun.test.ts`'s `api` mocking pattern and `RunSummary`/`RunResultsTable` tests respectively.)

```tsx
import { useEffect, useState } from 'react';
import { listRuns } from '../api/runs';
import { RunRecord } from '../types';

interface RunHistoryProps {
  refreshKey: unknown;
  onSelect: (runId: string) => void;
}

export default function RunHistory({ refreshKey, onSelect }: RunHistoryProps) {
  const [runs, setRuns] = useState<RunRecord[]>([]);

  useEffect(() => {
    listRuns()
      .then(setRuns)
      .catch(() => setRuns([]));
  }, [refreshKey]);

  if (runs.length === 0) {
    return <p>No runs yet.</p>;
  }

  return (
    <ul>
      {runs.map((run) => (
        <li key={run.id}>
          <button onClick={() => onSelect(run.id)}>
            {run.startedAt} — {run.status}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 6: Update `dashboard/test/App.test.tsx` to cover the wired dashboard**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App';
import * as api from '../src/api/runs';

describe('App', () => {
  beforeEach(() => {
    vi.spyOn(api, 'listRuns').mockResolvedValue([]);
  });

  it('renders the dashboard heading and a run trigger button', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'QA_TEST Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run Tests' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 7: Run the test and verify it fails**

Run: `cd dashboard && npm test`
Expected: FAIL — `App.tsx` doesn't yet render a "Run Tests" button.

- [ ] **Step 8: Rewrite `dashboard/src/App.tsx`**

```tsx
import { useEffect, useState } from 'react';
import RunTrigger from './components/RunTrigger';
import RunToast from './components/RunToast';
import RunSummary from './components/RunSummary';
import RunResultsTable from './components/RunResultsTable';
import RunHistory from './components/RunHistory';
import { usePollRun } from './hooks/usePollRun';

export default function App() {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const { run, error } = usePollRun(activeRunId);

  useEffect(() => {
    if (run && run.status !== 'running') {
      setHistoryKey((key) => key + 1);
    }
  }, [run?.status]);

  return (
    <main>
      <h1>QA_TEST Dashboard</h1>
      <RunTrigger onStarted={setActiveRunId} disabled={run?.status === 'running'} />
      {error && <p role="alert">{error}</p>}
      <RunToast run={run} />
      <RunSummary run={run} />
      <RunResultsTable tests={run?.tests} />
      <section>
        <h2>History</h2>
        <RunHistory refreshKey={historyKey} onSelect={setActiveRunId} />
      </section>
    </main>
  );
}
```

- [ ] **Step 9: Run the full dashboard test suite and verify it passes**

Run: `cd dashboard && npm test`
Expected: PASS — all of `App.test.tsx`, `RunTrigger.test.tsx`, `RunToast.test.tsx`, `RunSummary.test.tsx`, `RunResultsTable.test.tsx`, `usePollRun.test.ts`

- [ ] **Step 10: Commit**

```bash
git add dashboard/src/components/RunSummary.tsx dashboard/src/components/RunResultsTable.tsx dashboard/src/components/RunHistory.tsx dashboard/src/App.tsx dashboard/test/RunSummary.test.tsx dashboard/test/RunResultsTable.test.tsx dashboard/test/App.test.tsx
git commit -m "feat(dashboard): wire trigger, results, and history into the dashboard page"
```

---

### Task 10: End-to-end manual verification and docs

**Files:**
- Modify: `README.md` (repo root)
- Modify: `docs/record_conversation.md`

**Interfaces:**
- Consumes: the running `server/` (Task 2-5) and `dashboard/` (Task 6-9) apps.
- Produces: nothing new in code — this task proves the full stack works end-to-end against the real GSC Playwright suite and documents how to run it.

- [ ] **Step 1: Start the backend**

```bash
cd server && npm run dev
```
Expected log: `QA_TEST server listening on http://localhost:4000`

- [ ] **Step 2: Start the dashboard (in a second terminal)**

```bash
cd dashboard && npm run dev
```
Expected: Vite prints a local URL (typically `http://localhost:5173`).

- [ ] **Step 3: Drive the flow in a browser**

Open the dashboard URL. Click "Run Tests". Confirm:
- The button switches to "Starting…" then disables while the run is in progress.
- Because this hits the real `epaymentwebapp.gsc.com.my` site with `workers: 1`, the run takes as long as the Playwright suite normally does — this is expected, not a bug.
- Once finished, a toast appears (`data-testid="run-toast"`) with the pass/fail counts, the summary `<dl>` populates, the results table lists each spec, and the run appears at the top of History.
- Clicking "Run Tests" again while a run is in progress is disabled client-side; if triggered anyway (e.g. via a second browser tab), confirm the API returns `409` and no second Playwright process starts.

- [ ] **Step 4: Add a "Dashboard" section to `README.md`**

Append after the existing content:
```markdown
## Test Runner Dashboard

A React dashboard triggers the Playwright suite and shows results after each run.

```bash
# terminal 1
cd server && npm install && npm run dev

# terminal 2
cd dashboard && npm install && npm run dev
```

Open the dashboard URL Vite prints, then click "Run Tests". Only one run can be in flight
at a time — the GSC suite is intentionally unparallelized and untriggered by anything but
this manual button, to stay polite to the real site it tests against.
```

- [ ] **Step 5: Append a keypoints entry to `docs/record_conversation.md`**

Add a new dated section (use today's actual date) summarizing: built a `server/` (Express) + `dashboard/` (React/Vite) test-runner dashboard that triggers the Playwright suite and displays pass/fail results after each run, with a `409` guard against concurrent runs to keep GSC testing polite.

- [ ] **Step 6: Commit**

```bash
git add README.md docs/record_conversation.md
git commit -m "docs: document the test runner dashboard"
```

## Follow-ups (out of scope for this plan)

- Run history is in-memory only and resets on server restart — persisting to disk/SQLite is a possible later improvement, not needed for the initial dashboard.
- No auth on the API — fine for local-only use; would need addressing before deploying anywhere reachable by others.
- No live per-test streaming (results only appear once the whole run finishes) — matches "pop out after automate test" as requested; incremental streaming via SSE/WebSocket would be a separate future enhancement.
