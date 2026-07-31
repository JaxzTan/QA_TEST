import { createApp } from './app';

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

const app = createApp();
app.listen(PORT, () => {
  console.log(`QA_TEST server listening on http://localhost:${PORT}`);
});
