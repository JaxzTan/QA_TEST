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
