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
