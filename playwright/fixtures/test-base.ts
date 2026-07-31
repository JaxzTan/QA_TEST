import { test as base, expect } from '@playwright/test';
import { installPaymentGuard } from '../utils/guards';
import { fetchNowShowing, type Movie } from './catalogue';

/**
 * Every spec must import `test` from here, never from @playwright/test directly.
 * This guarantees the payment guard is active and catalogue data is available.
 */
export const test = base.extend<{ movies: Movie[] }>({
  page: async ({ page }, use) => {
    installPaymentGuard(page);
    await use(page);
  },
  movies: async ({ request }, use) => {
    await use(await fetchNowShowing(request));
  },
});

export { expect };
