import { useEffect, useState } from 'react';
import { listRuns } from '../api/runs';
import { RunRecord } from '../types';

interface RunHistoryProps {
  refreshKey: unknown;
  onSelect: (runId: string) => void;
}

export default function RunHistory({ refreshKey, onSelect }: RunHistoryProps) {
  const [runs, setRuns] = useState<RunRecord[]>([]);

  useEffect(() => {
    listRuns()
      .then(setRuns)
      .catch(() => setRuns([]));
  }, [refreshKey]);

  if (runs.length === 0) {
    return <p>No runs yet.</p>;
  }

  return (
    <ul>
      {runs.map((run) => (
        <li key={run.id}>
          <button onClick={() => onSelect(run.id)}>
            {run.startedAt} — {run.status}
          </button>
        </li>
      ))}
    </ul>
  );
}
