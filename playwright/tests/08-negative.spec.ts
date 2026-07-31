import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';
import { ShowtimePage } from '../pages/ShowtimePage';

/**
 * SCENARIO 8 — Cross-cutting negative scenarios.
 *
 * Things that should NOT happen, plus how the app behaves when its backend
 * misbehaves. These are the highest-value tests in the suite: the positive
 * tests confirm the happy path still works, these confirm the app fails safely.
 *
 * Note: nothing here logs in. The two login tests verify the login WALL exists
 * from the outside; they never submit credentials.
 */
test.describe('cross-cutting negative scenarios', () => {
  /**
   * THE test that changed this project's scope.
   *
   * Clicking any showtime bounces to /login — GSC has no guest booking, so the
   * entire funnel past this point needs an account. If GSC ever adds guest
   * checkout, this test fails and tells you the skipped funnel specs are now
   * reachable anonymously.
   */
  test('booking a showtime requires login (no guest checkout)', async ({ page }) => {
    await new MovieSelectionPage(page).goto();
    const s = new ShowtimePage(page);
    await s.showtimeOptions().first().waitFor({ state: 'visible', timeout: 20_000 });
    await s.clickFirstShowtime();

    await expect.poll(() => page.url(), { timeout: 20_000 }).toContain('/login');
    await expect(page.getByRole('button', { name: /^login$/i })).toBeVisible();
  });

  /**
   * Confirms the wall has no side door. Asserted by absence of guest wording so
   * that if GSC adds "continue as guest", this fails loudly rather than the
   * suite quietly continuing to assume login is mandatory.
   */
  test('login page offers no guest-booking escape hatch', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(4000);
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/continue as guest|book as guest|without an account/i);
  });

  /**
   * VERIFIED behaviour: the Angular router has a catch-all that silently sends any
   * unknown route to the default movie, rather than showing a 404. Pinned so a
   * future change is caught.
   */
  test('unknown route falls back to a valid movie route', async ({ page, movies }) => {
    await page.goto('/definitely-not-a-real-route', { waitUntil: 'domcontentloaded' });
    await expect
      .poll(() => page.url(), { timeout: 20_000 })
      .toMatch(/\/showtime-by-movies\/\d+\//);

    const code = page.url().match(/\/showtime-by-movies\/(\d+)\//)?.[1];
    expect(movies.some((m) => m.parentCode === code)).toBe(true);
  });

  /**
   * Guards against selling tickets for a screening that already happened.
   * Deliberately duplicates the check in 02-showtime — that one guards the date
   * strip's contract, this one is the standalone safety assertion, so removing
   * or loosening one does not silently drop the protection.
   */
  test('a past date cannot be requested via the date strip', async ({ page }) => {
    await new MovieSelectionPage(page).goto();
    const ids = await new ShowtimePage(page)
      .dateButtons()
      .evaluateAll((els) => els.map((e) => e.id));
    const today = new Date().toISOString().slice(0, 10);
    expect(ids.filter((id) => id < today)).toEqual([]);
  });

  /**
   * The real data source is the ASMX service at
   * epaymentapi.gsc.com.my/showtimews/service.asmx/* — NOT any `/api/` path.
   * Intercepting `**​/api/**` here would match nothing and give false confidence.
   */
  test('showtime API failure shows an error state, not a blank page', async ({ page }) => {
    await page.route('**/showtimews/**', (r) => r.fulfill({ status: 500, body: '{}' }));
    await page.goto('/showtime-by-movies', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText(/could not be processed/i)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/try again after/i)).toBeVisible();
    // Chrome must remain usable around the error.
    await expect(page.locator('app-navbar')).toBeVisible();
    expect(await page.locator('.showtime-option-container').count()).toBe(0);
  });

  /**
   * Resilience under latency. Injects a 2.5s delay into every showtimes call and
   * requires the page to still resolve — catching races where the UI gives up,
   * renders empty, or throws when data arrives later than expected.
   */
  test('slow showtime API still resolves to rendered content', async ({ page }) => {
    await page.route('**/showtimews/**', async (r) => {
      await new Promise((res) => setTimeout(res, 2500));
      await r.continue();
    });
    await page.goto('/showtime-by-movies', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('swiper-slide img').first()).toBeVisible({ timeout: 60_000 });
  });

  /**
   * Catches JS errors that do not visibly break the page but signal real bugs.
   * Third-party ad/analytics noise is filtered out, as is our own payment guard
   * (aborting a gateway request logs ERR_BLOCKED_BY_CLIENT) — otherwise this
   * test would fail for reasons that are not GSC's fault.
   */
  test('no application console errors on the booking entry page', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

    await new MovieSelectionPage(page).goto();
    await page.waitForTimeout(5000);

    // Third-party ad/analytics noise is out of scope — and the payment guard
    // deliberately aborts gateway requests, which also logs as a console error.
    const appErrors = errors.filter(
      (e) => !/doubleclick|googletag|gpt\.js|facebook|analytics|gtm|ERR_BLOCKED_BY_CLIENT|blockedbyclient/i.test(e),
    );
    expect(appErrors, `console errors:\n${appErrors.join('\n')}`).toEqual([]);
  });
});
