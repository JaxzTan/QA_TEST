import { test, expect } from '../fixtures/test-base';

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
