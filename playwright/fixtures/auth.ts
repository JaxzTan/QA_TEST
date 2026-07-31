import type { Page } from '@playwright/test';

/**
 * GSC has NO guest booking. Clicking any showtime redirects to /login, so every
 * step from ticket selection onward requires a real member account.
 *
 * Credentials are read from the environment and are never committed:
 *   GSC_MOBILE=123456789   (without the +60 prefix)
 *   GSC_PASSWORD=...
 *
 * Use a throwaway/test account — never a personal one with saved payment methods.
 */
export const AUTH_CONFIGURED = Boolean(process.env.GSC_MOBILE && process.env.GSC_PASSWORD);

export const AUTH_SKIP_REASON =
  'GSC requires login to reach this step and no GSC_MOBILE/GSC_PASSWORD is set. ' +
  'Set both env vars with a throwaway account to enable these specs.';

export async function login(page: Page) {
  if (!AUTH_CONFIGURED) throw new Error('login() called without credentials configured');

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel(/mobile/i).fill(process.env.GSC_MOBILE!);
  await page.getByLabel(/password/i).fill(process.env.GSC_PASSWORD!);
  await page.getByRole('button', { name: /^login$/i }).click();

  // Landing anywhere other than /login means the session was established.
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 30_000 });
}
