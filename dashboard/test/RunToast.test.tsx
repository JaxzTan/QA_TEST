import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RunToast from '../src/components/RunToast';

describe('RunToast', () => {
  it('renders nothing while a run is in progress', () => {
    render(<RunToast run={{ id: 'r1', status: 'running', startedAt: new Date().toISOString() }} />);
    expect(screen.queryByTestId('run-toast')).not.toBeInTheDocument();
  });

  it('pops out a summary message once the run completes', () => {
    render(
      <RunToast
        run={{
          id: 'r1',
          status: 'completed',
          startedAt: new Date().toISOString(),
          summary: { total: 3, passed: 2, failed: 1, skipped: 0 },
        }}
      />
    );
    expect(screen.getByTestId('run-toast')).toHaveTextContent('2 passed, 1 failed');
  });
});
