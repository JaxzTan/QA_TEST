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
