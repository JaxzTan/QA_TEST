import { RunRecord } from '../types';

interface RunSummaryProps {
  run: RunRecord | null;
}

export default function RunSummary({ run }: RunSummaryProps) {
  if (!run) {
    return <p>No run selected yet.</p>;
  }

  if (run.status === 'running') {
    return <p>Run in progress…</p>;
  }

  if (run.status === 'errored') {
    return <p role="alert">Run errored: {run.errorMessage}</p>;
  }

  const { total = 0, passed = 0, failed = 0, skipped = 0 } = run.summary ?? {};

  return (
    <dl>
      <dt>Total</dt>
      <dd>{total}</dd>
      <dt>Passed</dt>
      <dd>{passed}</dd>
      <dt>Failed</dt>
      <dd>{failed}</dd>
      <dt>Skipped</dt>
      <dd>{skipped}</dd>
    </dl>
  );
}
