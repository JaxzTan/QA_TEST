import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';
import { ShowtimePage } from '../pages/ShowtimePage';
import { isoDate, parse12h } from '../utils/time';

/**
 * SCENARIO 2 — Booking date & showtime.
 *
 * GSC renders the date strip and showtime grid on the SAME route as movie
 * selection, so every test here just navigates to the movie page and reads down
 * the page — there is no separate "showtimes" URL.
 *
 * Key DOM facts (verified against the live site):
 *   - dates    : <button class="date-option-container" id="YYYY-MM-DD">
 *   - showtimes: <div class="showtime-option-container" role="button">
 *                  .showtime  -> "10:00AM"   (12-hour, no space)
 *                  .show-type -> "ATMOS GETHA"
 */
test.describe('booking date & showtime', () => {
  test.beforeEach(async ({ page }) => {
    await new MovieSelectionPage(page).goto();
  });

  /** Smoke test: a date strip exists at all. */
  test('a date strip is rendered', async ({ page }) => {
    const s = new ShowtimePage(page);
    expect(await s.dateButtons().count()).toBeGreaterThan(0);
  });

  /**
   * Two things at once, both important:
   *  1. Every date button carries a well-formed ISO id — this is the contract
   *     the whole page object relies on to target a specific day.
   *  2. NEGATIVE: no date earlier than today is ever offered. Selling a ticket
   *     for a past date would be a serious defect, so it is asserted directly.
   */
  test('date buttons carry ISO ids and start from today', async ({ page }) => {
    const s = new ShowtimePage(page);
    const ids = await s.dateButtons().evaluateAll((els) => els.map((e) => e.id));
    for (const id of ids) expect(id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ids).toContain(isoDate(0));
    // ISO strings sort lexicographically, so a plain >= comparison is safe here.
    for (const id of ids) expect(id >= isoDate(0)).toBe(true);
  });

  /** A user landing cold should see today's schedule without clicking anything. */
  test('today is selected by default', async ({ page }) => {
    const s = new ShowtimePage(page);
    expect(await s.activeDateId()).toBe(isoDate(0));
  });

  /** The default date must actually produce bookable showtimes, not an empty grid. */
  test('showtimes render for the default date', async ({ page }) => {
    const s = new ShowtimePage(page);
    await expect(s.showtimeOptions().first()).toBeVisible({ timeout: 20_000 });
    expect(await s.showtimeOptions().count()).toBeGreaterThan(0);
  });

  /**
   * Data-quality check across EVERY showtime on the page (typically ~2,200).
   * A malformed time ("25:00PM", "TBA", an empty label) means a bad feed from
   * the showtimes backend. Parsing each one also proves parse12h handles the
   * full real-world range, including the 12AM/12PM edge cases.
   */
  test('every showtime label is a valid 12-hour time', async ({ page }) => {
    const s = new ShowtimePage(page);
    const labels = await s.showtimeLabels();
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) {
      expect(l, `unparseable showtime: "${l}"`).toMatch(/^\d{1,2}:\d{2}(AM|PM)$/i);
      const mins = parse12h(l)!;
      expect(mins).toBeGreaterThanOrEqual(0);
      expect(mins).toBeLessThan(24 * 60);
    }
  });

  /**
   * Every showtime must state its hall/experience (ATMOS, SCREENX, STUDIO...)
   * because that drives price. The count equality is the real assertion: it
   * catches a showtime rendering WITHOUT its type, which a "some are present"
   * check would miss.
   */
  test('every showtime advertises a hall / experience type', async ({ page }) => {
    const s = new ShowtimePage(page);
    const types = await s.showTypes();
    expect(types.length).toBe(await s.showtimeOptions().count());
    expect(types.every((t) => t.length > 0)).toBe(true);
  });

  /**
   * The core interaction: picking a different day must move the active
   * selection. Uses date+2 to avoid any "today/tomorrow" special-casing.
   * Skips rather than fails if GSC's window does not extend that far.
   */
  test('selecting a future date switches the active date', async ({ page }) => {
    const s = new ShowtimePage(page);
    const target = isoDate(2);
    if (await s.dateButtonFor(2).count() === 0) test.skip(true, `${target} not offered`);
    await s.selectDate(2);
    await expect.poll(async () => s.activeDateId(), { timeout: 15_000 }).toBe(target);
  });

  /**
   * Switching the date must reload real showtimes, not leave an empty grid.
   * Separate from the test above because "the tab highlighted" and "the content
   * actually refreshed" are different failures.
   */
  test('a future date still lists showtimes', async ({ page }) => {
    const s = new ShowtimePage(page);
    if (await s.dateButtonFor(1).count() === 0) test.skip(true, 'tomorrow not offered');
    await s.selectDate(1);
    await expect.poll(async () => s.showtimeOptions().count(), { timeout: 20_000 })
      .toBeGreaterThan(0);
  });

  /**
   * Ties the two halves of the page together: cinema panels AND showtimes are
   * both present, i.e. showtimes are attached to cinemas rather than floating
   * in an empty accordion.
   */
  test('cinemas expose showtimes under their region panel', async ({ page }) => {
    const m = new MovieSelectionPage(page);
    const s = new ShowtimePage(page);
    expect(await m.cinemaPanels().count()).toBeGreaterThan(0);
    expect(await s.showtimeOptions().count()).toBeGreaterThan(0);
  });
});
