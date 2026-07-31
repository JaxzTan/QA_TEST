import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RunSummary from '../src/components/RunSummary';

describe('RunSummary', () => {
  it('shows a placeholder when no run has been selected', () => {
    render(<RunSummary run={null} />);
    expect(screen.getByText('No run selected yet.')).toBeInTheDocument();
  });

  it('renders pass/fail counts for a completed run', () => {
    render(
      <RunSummary
        run={{
          id: 'r1',
          status: 'completed',
          startedAt: new Date().toISOString(),
          summary: { total: 5, passed: 4, failed: 1, skipped: 0 },
        }}
      />
    );
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });
});
