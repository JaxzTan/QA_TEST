import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RunResultsTable from '../src/components/RunResultsTable';

describe('RunResultsTable', () => {
  it('renders nothing when there are no tests', () => {
    const { container } = render(<RunResultsTable tests={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a row per test result', () => {
    render(
      <RunResultsTable
        tests={[{ title: 'shows now-showing movies', file: 'now-showing.spec.ts', status: 'passed', duration: 120 }]}
      />
    );
    expect(screen.getByText('shows now-showing movies')).toBeInTheDocument();
    expect(screen.getByText('passed')).toBeInTheDocument();
  });
});
