import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';

/**
 * SCENARIO 1 — Movie / cinema selection.
 *
 * Covers the first step of the booking funnel: can a user land on the booking
 * app, see the films that are genuinely showing, switch between them, and see
 * which cinemas carry them?
 *
 * Data comes from the `movies` fixture (GSC's own published now-showing list),
 * so nothing here is hardcoded — the catalogue rotates weekly.
 */
test.describe('movie & cinema selection', () => {
  /**
   * Smoke test: the movie carousel actually renders.
   * If this fails, every other test in this file is meaningless — the SPA
   * never booted or the Swiper markup changed.
   */
  test('booking entry renders the movie carousel', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    expect(await p.movieSlides().count()).toBeGreaterThan(0);
  });

  /**
   * GSC never leaves you on the bare /showtime-by-movies path — it rewrites to
   * /showtime-by-movies/{parentCode}/{slug}. Later tests read parentCode out of
   * the URL to know which movie is active, so that contract is pinned here.
   */
  test('entry URL redirects to a concrete movie route', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    expect(page.url()).toMatch(/\/showtime-by-movies\/\d+\//);
    expect(await p.currentParentCode()).toMatch(/^\d+$/);
  });

  /**
   * Cross-system consistency: the booking app and the marketing CMS are two
   * separate systems. This catches them drifting apart — e.g. the CMS still
   * advertising films the booking engine has dropped.
   *
   * Matched on a normalised prefix because the two systems punctuate titles
   * differently ("Spider-Man: Brand New Day " vs "SPIDER-MAN: BRAND NEW DAY").
   */
  test('carousel movies overlap the published now-showing catalogue', async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();

    const onSite = (await p.movieTitles()).map((t) => t.toLowerCase());
    expect(onSite.length).toBeGreaterThan(0);

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
    const siteKeys = new Set(onSite.map(norm));
    const matched = movies.filter((m) => siteKeys.has(norm(m.title)));

    expect(
      matched.length,
      `no catalogue title matched the carousel. carousel=${onSite.slice(0, 5).join(' | ')}`,
    ).toBeGreaterThan(0);
  });

  /**
   * The movie GSC auto-selects must be one that is actually showing — not a
   * stale or coming-soon entry. Verified by parentCode, which is exact,
   * rather than by title string matching.
   */
  test('the default movie is a real now-showing title', async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const code = await p.currentParentCode();
    expect(movies.some((m) => m.parentCode === code)).toBe(true);
  });

  /**
   * The core interaction of this step: picking a different film must actually
   * change what you are booking. Asserting on the route (not the poster) proves
   * application state changed, not just the carousel scrolling.
   */
  test('selecting another movie changes the route', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const before = await p.currentParentCode();

    if (await p.movieSlides().count() < 2) test.skip(true, 'only one movie in carousel');
    await p.selectMovieByIndex(1);

    // Poll: the Angular route updates asynchronously after the click.
    await expect
      .poll(async () => p.currentParentCode(), { timeout: 15_000 })
      .not.toBe(before);
  });

  /**
   * Cinema selection. GSC groups cinemas into Angular Material accordion panels
   * titled "Region - Cinema", e.g. "Kuala Lumpur - Mid Valley Megamall".
   * The hyphen check confirms the grouping is intact, not just that text exists.
   */
  test('cinemas are listed and grouped by region', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const names = await p.cinemaNames();
    expect(names.length).toBeGreaterThan(0);
    expect(names.some((n) => n.includes('-'))).toBe(true);
  });

  /**
   * The region dropdown is how users narrow a long cinema list. It is a
   * `mat-select`, not a native <select>, so it needs its own locator.
   */
  test('region filter control is present', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    await expect(p.regionFilter()).toBeVisible();
  });

  /**
   * NEGATIVE — documents VERIFIED behaviour, not desired behaviour.
   *
   * GSC does not 404 on an unknown movie id. It silently redirects to the default
   * movie (observed: id 00000000 -> /showtime-by-movies/5099/...). The user is never
   * stranded, but they also are not told the id was invalid, and the URL they
   * requested is not the one they end up booking against.
   *
   * This test pins the redirect so a future change to it is caught. If GSC later
   * adds a proper not-found state, this test SHOULD fail — update it then.
   */
  test('unknown movie id falls back to a valid movie route', async ({ page, movies }) => {
    await page.goto('/showtime-by-movies/00000000/does-not-exist', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(8000);

    // It must not leave the bogus id in the URL.
    expect(page.url()).not.toContain('00000000');

    // Whatever it landed on must be a genuine now-showing movie.
    const code = page.url().match(/\/showtime-by-movies\/(\d+)\//)?.[1];
    expect(code, `did not redirect to a movie route: ${page.url()}`).toMatch(/^\d+$/);
    expect(movies.some((m) => m.parentCode === code)).toBe(true);
  });
});
