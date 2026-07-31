import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';
import { ShowtimePage } from '../pages/ShowtimePage';
import { AUTH_CONFIGURED, AUTH_SKIP_REASON, login } from '../fixtures/auth';
import { parseRM, sumLineItems } from '../utils/money';

/**
 * Tasks 5–9 of docs/plan.md: ticket selection, seat selection, booking information,
 * price validation, and checkout navigation.
 *
 * ── WHY THIS FILE SKIPS BY DEFAULT ────────────────────────────────────────────
 * GSC has no guest booking. Clicking any showtime redirects to /login, so none of
 * these steps are reachable anonymously. These specs are written and wired, but
 * their selectors are UNVERIFIED — they could not be observed without an account.
 *
 * To enable:
 *   GSC_MOBILE=1XXXXXXXX GSC_PASSWORD=... npx playwright test
 *
 * Expect the first authenticated run to need selector corrections. That is normal:
 * fix the locators against the real DOM, do not weaken the assertions.
 * ──────────────────────────────────────────────────────────────────────────────
 */
test.describe('authenticated booking funnel', () => {
  // SKIPPED BY REQUEST — these specs log in and assert on money.
  // They are kept (not deleted) so they can be re-enabled by removing this line
  // and restoring the credential gate: test.skip(!AUTH_CONFIGURED, AUTH_SKIP_REASON);
  test.skip(true, 'Skipped by request: touches login and payment amounts.');

  test.beforeEach(async ({ page }) => {
    await login(page);
    await new MovieSelectionPage(page).goto();
    const s = new ShowtimePage(page);
    await s.showtimeOptions().first().waitFor({ state: 'visible', timeout: 20_000 });
    await s.clickFirstShowtime();
  });

  // Release any held seats so tests never strand real inventory.
  test.afterEach(async ({ page }) => {
    const selected = page.locator('[class*="selected"]');
    for (let i = (await selected.count()) - 1; i >= 0; i--) {
      await selected.nth(i).click({ timeout: 3000 }).catch(() => {});
    }
  });

  // ── Task 5: ticket selection ───────────────────────────────────────────────
  test('ticket types are listed with prices', async ({ page }) => {
    await expect(page.getByText(/RM\s?\d/).first()).toBeVisible({ timeout: 20_000 });
  });

  test('ticket quantity increments and decrements', async ({ page }) => {
    const plus = page.getByRole('button', { name: /\+|add|increase/i }).first();
    const minus = page.getByRole('button', { name: /-|minus|decrease/i }).first();

    await plus.click();
    await plus.click();
    await expect(page.getByText(/\b2\b/).first()).toBeVisible();

    await minus.click();
    await expect(page.getByText(/\b1\b/).first()).toBeVisible();
  });

  // NEGATIVE: quantity must not go below zero.
  test('ticket quantity cannot go negative', async ({ page }) => {
    const minus = page.getByRole('button', { name: /-|minus|decrease/i }).first();
    for (let i = 0; i < 3; i++) await minus.click({ timeout: 3000 }).catch(() => {});
    await expect(page.getByText(/-\d/)).toHaveCount(0);
  });

  // NEGATIVE: cannot proceed with no tickets chosen.
  test('cannot continue with zero tickets', async ({ page }) => {
    const next = page.getByRole('button', { name: /continue|next|proceed|select seat/i }).first();
    if (await next.isEnabled().catch(() => false)) {
      await next.click();
      await expect(page.getByText(/select at least|minimum|required/i).first()).toBeVisible();
    } else {
      await expect(next).toBeDisabled();
    }
  });

  // ── Task 6: seat selection ─────────────────────────────────────────────────
  test('seat map renders with a legend', async ({ page }) => {
    await page.getByRole('button', { name: /\+|add|increase/i }).first().click();
    await page.getByRole('button', { name: /continue|next|proceed|select seat/i }).first().click();

    await expect(page.locator('[class*="seat"]').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/available/i).first()).toBeVisible();
  });

  // NEGATIVE: occupied seats must not become selectable.
  test('occupied seats cannot be selected', async ({ page }) => {
    await page.getByRole('button', { name: /\+|add|increase/i }).first().click();
    await page.getByRole('button', { name: /continue|next|proceed|select seat/i }).first().click();

    const occupied = page.locator('[class*="occupied"], [class*="sold"], [class*="unavailable"]');
    if ((await occupied.count()) === 0) test.skip(true, 'no occupied seats in this session');

    const before = await page.locator('[class*="selected"]').count();
    await occupied.first().click({ force: true }).catch(() => {});
    expect(await page.locator('[class*="selected"]').count()).toBe(before);
  });

  // ── Task 8: price validation (computed, never merely "visible") ────────────
  test('displayed total equals quantity x unit price', async ({ page }) => {
    const row = page.locator('*', { hasText: /RM\s?\d/ }).last();
    const unit = parseRM(await row.innerText());

    await page.getByRole('button', { name: /\+|add|increase/i }).first().click();
    await page.getByRole('button', { name: /\+|add|increase/i }).first().click();

    const totalText = await page.getByText(/total/i).last().innerText();
    expect(parseRM(totalText)).toBeCloseTo(sumLineItems([{ qty: 2, unit }]), 2);
  });

  test('all displayed prices are well-formed and non-negative', async ({ page }) => {
    for (const txt of await page.getByText(/RM\s?\d/).allInnerTexts()) {
      expect(parseRM(txt)).toBeGreaterThanOrEqual(0);
    }
  });

  // ── Task 9: checkout boundary — MUST NOT complete a purchase ──────────────
  test('proceeding reaches the payment step without transacting', async ({ page }) => {
    await page.getByRole('button', { name: /\+|add|increase/i }).first().click();
    await page.getByRole('button', { name: /continue|next|proceed/i }).first().click();

    await expect(page.getByText(/payment|card|fpx|e-?wallet/i).first())
      .toBeVisible({ timeout: 30_000 });

    // The payment guard in fixtures/test-base.ts blocks every gateway host, so
    // reaching this screen can never turn into a real charge.
  });
});
