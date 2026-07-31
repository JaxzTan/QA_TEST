export type RunStatus = 'running' | 'completed' | 'errored';

export interface TestResult {
  title: string;
  file: string;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut' | 'interrupted';
  duration: number;
  error?: string;
}

export interface RunSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
}

export interface RunRecord {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  summary?: RunSummary;
  tests?: TestResult[];
  errorMessage?: string;
}
