import { useEffect, useState } from 'react';
import { RunRecord } from '../types';

interface RunToastProps {
  run: RunRecord | null;
}

export default function RunToast({ run }: RunToastProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (run && run.status !== 'running') {
      setVisible(true);
      const timer = setTimeout(() => setVisible(false), 6000);
      return () => clearTimeout(timer);
    }
    setVisible(false);
  }, [run?.status, run?.id]);

  if (!run || !visible || run.status === 'running') {
    return null;
  }

  const message =
    run.status === 'completed'
      ? `Run finished: ${run.summary?.passed ?? 0} passed, ${run.summary?.failed ?? 0} failed`
      : `Run errored: ${run.errorMessage ?? 'unknown error'}`;

  return (
    <div role="status" data-testid="run-toast">
      {message}
    </div>
  );
}
