import { TestResult } from '../types';

interface RunResultsTableProps {
  tests: TestResult[] | undefined;
}

export default function RunResultsTable({ tests }: RunResultsTableProps) {
  if (!tests || tests.length === 0) {
    return null;
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Test</th>
          <th>File</th>
          <th>Status</th>
          <th>Duration (ms)</th>
        </tr>
      </thead>
      <tbody>
        {tests.map((test) => (
          <tr key={`${test.file}:${test.title}`}>
            <td>{test.title}</td>
            <td>{test.file}</td>
            <td>{test.status}</td>
            <td>{test.duration}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
