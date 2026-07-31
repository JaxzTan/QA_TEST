import { useEffect, useState } from 'react';
import RunTrigger from './components/RunTrigger';
import RunToast from './components/RunToast';
import RunSummary from './components/RunSummary';
import RunResultsTable from './components/RunResultsTable';
import RunHistory from './components/RunHistory';
import { usePollRun } from './hooks/usePollRun';

export default function App() {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const { run, error } = usePollRun(activeRunId);

  useEffect(() => {
    if (run && run.status !== 'running') {
      setHistoryKey((key) => key + 1);
    }
  }, [run?.status]);

  return (
    <main>
      <h1>QA_TEST Dashboard</h1>
      <RunTrigger onStarted={setActiveRunId} disabled={run?.status === 'running'} />
      {error && <p role="alert">{error}</p>}
      <RunToast run={run} />
      <RunSummary run={run} />
      <RunResultsTable tests={run?.tests} />
      <section>
        <h2>History</h2>
        <RunHistory refreshKey={historyKey} onSelect={setActiveRunId} />
      </section>
    </main>
  );
}
