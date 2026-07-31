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
