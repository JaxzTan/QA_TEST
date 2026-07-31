import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';
import { ShowtimePage } from '../pages/ShowtimePage';
import { isoDate, parse12h } from '../utils/time';

test.describe('booking date & showtime', () => {
  test.beforeEach(async ({ page }) => {
    await new MovieSelectionPage(page).goto();
  });

  test('a date strip is rendered', async ({ page }) => {
    const s = new ShowtimePage(page);
    expect(await s.dateButtons().count()).toBeGreaterThan(0);
  });

  test('date buttons carry ISO ids and start from today', async ({ page }) => {
    const s = new ShowtimePage(page);
    const ids = await s.dateButtons().evaluateAll((els) => els.map((e) => e.id));
    for (const id of ids) expect(id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ids).toContain(isoDate(0));
    // No past dates may be offered.
    for (const id of ids) expect(id >= isoDate(0)).toBe(true);
  });

  test('today is selected by default', async ({ page }) => {
    const s = new ShowtimePage(page);
    expect(await s.activeDateId()).toBe(isoDate(0));
  });

  test('showtimes render for the default date', async ({ page }) => {
    const s = new ShowtimePage(page);
    await expect(s.showtimeOptions().first()).toBeVisible({ timeout: 20_000 });
    expect(await s.showtimeOptions().count()).toBeGreaterThan(0);
  });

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

  test('every showtime advertises a hall / experience type', async ({ page }) => {
    const s = new ShowtimePage(page);
    const types = await s.showTypes();
    expect(types.length).toBe(await s.showtimeOptions().count());
    expect(types.every((t) => t.length > 0)).toBe(true);
  });

  test('selecting a future date switches the active date', async ({ page }) => {
    const s = new ShowtimePage(page);
    const target = isoDate(2);
    if (await s.dateButtonFor(2).count() === 0) test.skip(true, `${target} not offered`);
    await s.selectDate(2);
    await expect.poll(async () => s.activeDateId(), { timeout: 15_000 }).toBe(target);
  });

  test('a future date still lists showtimes', async ({ page }) => {
    const s = new ShowtimePage(page);
    if (await s.dateButtonFor(1).count() === 0) test.skip(true, 'tomorrow not offered');
    await s.selectDate(1);
    await expect.poll(async () => s.showtimeOptions().count(), { timeout: 20_000 })
      .toBeGreaterThan(0);
  });

  test('cinemas expose showtimes under their region panel', async ({ page }) => {
    const m = new MovieSelectionPage(page);
    const s = new ShowtimePage(page);
    expect(await m.cinemaPanels().count()).toBeGreaterThan(0);
    expect(await s.showtimeOptions().count()).toBeGreaterThan(0);
  });
});
