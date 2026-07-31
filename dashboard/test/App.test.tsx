import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App';
import * as api from '../src/api/runs';

describe('App', () => {
  beforeEach(() => {
    vi.spyOn(api, 'listRuns').mockResolvedValue([]);
  });

  it('renders the dashboard heading and a run trigger button', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'QA_TEST Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run Tests' })).toBeInTheDocument();
  });
});
