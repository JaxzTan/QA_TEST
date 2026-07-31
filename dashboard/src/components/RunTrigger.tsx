import { useState } from 'react';
import { triggerRun } from '../api/runs';

interface RunTriggerProps {
  onStarted: (runId: string) => void;
  disabled?: boolean;
}

export default function RunTrigger({ onStarted, disabled }: RunTriggerProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    try {
      const { id } = await triggerRun();
      onStarted(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button onClick={handleClick} disabled={disabled || pending}>
        {pending ? 'Starting…' : 'Run Tests'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
