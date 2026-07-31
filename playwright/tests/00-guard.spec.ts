import { test, expect } from '../fixtures/test-base';

/**
 * SAFETY TEST — verifies the safety net itself.
 *
 * `utils/guards.ts` blocks every payment-gateway host on every test in the suite.
 * That guard is what makes it impossible for an automated run to complete a real
 * purchase on GSC's production site.
 *
 * A guard that silently stopped working would be worse than no guard, so this
 * test proves it actually blocks by attempting a fetch to a known gateway and
 * requiring it to be refused.
 */
test('payment gateway requests are blocked', async ({ page }) => {
  await page.goto('/showtime-by-movies');
  const res = await page.evaluate(async () => {
    try {
      await fetch('https://sandbox.ipay88.com/epayment/entry.asp');
      return 'ALLOWED';
    } catch {
      return 'BLOCKED';
    }
  });
  expect(res).toBe('BLOCKED');
});
