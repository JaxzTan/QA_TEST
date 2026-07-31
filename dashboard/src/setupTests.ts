import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// @testing-library/react's auto-cleanup relies on a global `afterEach`, which
// isn't present because this project doesn't enable vitest's `globals` mode.
// Register it explicitly so each test starts from a clean DOM.
afterEach(() => {
  cleanup();
});
