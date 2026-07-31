import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/runner', () => ({ runPlaywrightTests: vi.fn() }));

import { createApp } from '../src/app';
import { resetStore } from '../src/store';

describe('runs API', () => {
  beforeEach(() => {
    resetStore();
  });

  it('starts a run and returns its id', async () => {
    const app = createApp();
    const res = await request(app).post('/api/runs');
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf('string');
  });

  it('rejects a second run while one is in progress', async () => {
    const app = createApp();
    await request(app).post('/api/runs');
    const res = await request(app).post('/api/runs');
    expect(res.status).toBe(409);
  });

  it('returns 404 for an unknown run id', async () => {
    const app = createApp();
    const res = await request(app).get('/api/runs/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('lists runs after creating one', async () => {
    const app = createApp();
    const created = await request(app).post('/api/runs');
    const res = await request(app).get('/api/runs');
    expect(res.status).toBe(200);
    expect(res.body.map((r: { id: string }) => r.id)).toContain(created.body.id);
  });
});
