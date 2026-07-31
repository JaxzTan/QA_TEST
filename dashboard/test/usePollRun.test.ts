import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { usePollRun } from '../src/hooks/usePollRun';
import * as api from '../src/api/runs';

describe('usePollRun', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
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

    const { result, unmount } = renderHook(() => usePollRun('run-1'));

    await waitFor(() => expect(result.current.run?.status).toBe('completed'));
    expect(getRunSpy).toHaveBeenCalledWith('run-1');
    unmount();
  });

  it('surfaces fetch errors', async () => {
    vi.spyOn(api, 'getRun').mockRejectedValue(new Error('network down'));

    const { result, unmount } = renderHook(() => usePollRun('run-1'));

    await waitFor(() => expect(result.current.error).toBe('network down'));
    unmount();
  });

  it('retries after a transient failure and recovers on the next successful poll', async () => {
    vi.useFakeTimers();
    const getRunSpy = vi
      .spyOn(api, 'getRun')
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({
        id: 'run-1',
        status: 'completed',
        startedAt: new Date().toISOString(),
        summary: { total: 1, passed: 1, failed: 0, skipped: 0 },
      });

    const { result, unmount } = renderHook(() => usePollRun('run-1'));

    // Initial poll fires immediately and rejects.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.error).toBe('network down');
    expect(result.current.run).toBeNull();
    expect(getRunSpy).toHaveBeenCalledTimes(1);

    // Advance past the 2s retry delay; the retry succeeds and should clear the error.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(getRunSpy).toHaveBeenCalledTimes(2);
    expect(result.current.run?.status).toBe('completed');
    expect(result.current.error).toBeNull();

    unmount();
  });

  it('gives up after 3 consecutive failures and stops polling', async () => {
    vi.useFakeTimers();
    const getRunSpy = vi.spyOn(api, 'getRun').mockRejectedValue(new Error('network down'));

    const { result, unmount } = renderHook(() => usePollRun('run-1'));

    // Failure 1 (immediate poll on mount).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(getRunSpy).toHaveBeenCalledTimes(1);

    // Failure 2.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(getRunSpy).toHaveBeenCalledTimes(2);

    // Failure 3 - hits the cap, so no further retry should be scheduled.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(getRunSpy).toHaveBeenCalledTimes(3);
    expect(result.current.error).toBe('network down');

    // Advance well past another interval; the call count must not increase further.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(getRunSpy).toHaveBeenCalledTimes(3);
    expect(result.current.error).toBe('network down');

    unmount();
  });
});
