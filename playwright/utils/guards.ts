import type { Page } from '@playwright/test';

/** Any host or path that could initiate a real transaction. */
const BLOCKED = [
  /ipay88/i, /razer/i, /molpay/i, /stripe/i, /paypal/i,
  /fpx/i, /billplz/i, /senangpay/i,
  /\/payment/i, /\/pay\b/i, /\/checkout\/confirm/i,
];

/**
 * Hard-blocks any request that could reach a payment gateway.
 * Installed for every test via fixtures/test-base.ts — no spec may opt out.
 */
export function installPaymentGuard(page: Page) {
  const hits: string[] = [];
  page.route('**/*', (route) => {
    const url = route.request().url();
    if (BLOCKED.some((re) => re.test(url))) {
      hits.push(url);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  return { hits };
}
