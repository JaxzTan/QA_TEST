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
