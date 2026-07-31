import { defineConfig, devices } from '@playwright/test';

// GSC booking app (Angular SPA). Override with BASE_URL when needed.
const BASE_URL = process.env.BASE_URL ?? 'https://epaymentwebapp.gsc.com.my';

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',

  // Third-party production site — stay polite. Never parallelise, never schedule.
  fullyParallel: false,
  workers: 1,
  retries: 1,
  forbidOnly: !!process.env.CI,

  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['list'],
    ['json', { outputFile: 'test-results/results.json' }],
  ],

  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    // GSC's SPA is genuinely slow to boot; 30s produced real flakes.
    navigationTimeout: 60_000,
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
