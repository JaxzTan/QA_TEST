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
