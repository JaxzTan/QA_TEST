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
