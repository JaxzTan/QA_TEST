import { Router } from 'express';
import { createRun, getRun, listRuns, hasActiveRun } from '../store';
import { runPlaywrightTests } from '../runner';

export const runsRouter = Router();

runsRouter.post('/', (_req, res) => {
  if (hasActiveRun()) {
    return res.status(409).json({ error: 'A run is already in progress' });
  }

  const run = createRun();
  runPlaywrightTests(run.id);
  res.status(201).json({ id: run.id });
});

runsRouter.get('/:id', (req, res) => {
  const run = getRun(req.params.id);
  if (!run) {
    return res.status(404).json({ error: 'Run not found' });
  }
  res.json(run);
});

runsRouter.get('/', (_req, res) => {
  res.json(listRuns());
});
