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
