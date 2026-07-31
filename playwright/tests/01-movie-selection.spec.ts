import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';

test.describe('movie & cinema selection', () => {
  test('booking entry renders the movie carousel', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    expect(await p.movieSlides().count()).toBeGreaterThan(0);
  });

  test('entry URL redirects to a concrete movie route', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    expect(page.url()).toMatch(/\/showtime-by-movies\/\d+\//);
    expect(await p.currentParentCode()).toMatch(/^\d+$/);
  });

  test('carousel movies overlap the published now-showing catalogue', async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();

    const onSite = (await p.movieTitles()).map((t) => t.toLowerCase());
    expect(onSite.length).toBeGreaterThan(0);

    // Compare on a normalised prefix — the booking app and CMS punctuate differently.
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
    const siteKeys = new Set(onSite.map(norm));
    const matched = movies.filter((m) => siteKeys.has(norm(m.title)));

    expect(
      matched.length,
      `no catalogue title matched the carousel. carousel=${onSite.slice(0, 5).join(' | ')}`,
    ).toBeGreaterThan(0);
  });

  test('the default movie is a real now-showing title', async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const code = await p.currentParentCode();
    expect(movies.some((m) => m.parentCode === code)).toBe(true);
  });

  test('selecting another movie changes the route', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const before = await p.currentParentCode();

    if (await p.movieSlides().count() < 2) test.skip(true, 'only one movie in carousel');
    await p.selectMovieByIndex(1);

    await expect
      .poll(async () => p.currentParentCode(), { timeout: 15_000 })
      .not.toBe(before);
  });

  test('cinemas are listed and grouped by region', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const names = await p.cinemaNames();
    expect(names.length).toBeGreaterThan(0);
    // Panel titles read "Region - Cinema", e.g. "Kuala Lumpur - Mid Valley Megamall".
    expect(names.some((n) => n.includes('-'))).toBe(true);
  });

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
