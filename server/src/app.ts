import express from 'express';
import cors from 'cors';
import { runsRouter } from './routes/runs';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/runs', runsRouter);

  return app;
}
