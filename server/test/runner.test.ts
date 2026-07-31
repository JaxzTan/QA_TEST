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
