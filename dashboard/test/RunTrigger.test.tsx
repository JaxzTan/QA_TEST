import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RunTrigger from '../src/components/RunTrigger';
import * as api from '../src/api/runs';

describe('RunTrigger', () => {
  it('calls onStarted with the new run id after a successful trigger', async () => {
    vi.spyOn(api, 'triggerRun').mockResolvedValue({ id: 'run-42' });
    const onStarted = vi.fn();

    render(<RunTrigger onStarted={onStarted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Run Tests' }));

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('run-42'));
  });

  it('shows an error message when triggering fails', async () => {
    vi.spyOn(api, 'triggerRun').mockRejectedValue(new Error('A run is already in progress'));

    render(<RunTrigger onStarted={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Run Tests' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('A run is already in progress'));
  });
});
