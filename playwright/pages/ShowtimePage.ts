import type { Page, Locator } from '@playwright/test';
import { isoDate, parse12h } from '../utils/time';

/**
 * Date + showtime step, rendered on the same route as movie selection.
 *
 * Confirmed against the live DOM:
 *  - Dates are `button.date-option-container` with `id="YYYY-MM-DD"` — stable and
 *    directly addressable. Selected date carries the `active` class.
 *  - Showtimes are `div.showtime-option-container[role=button]` containing
 *    `.showtime` (e.g. "10:00AM") and `.show-type` (e.g. "ATMOS GETHA").
 *  - Clicking a showtime REDIRECTS TO /login — GSC has no guest booking.
 */
export class ShowtimePage {
  constructor(private page: Page) {}

  dateButtons(): Locator {
    return this.page.locator('button.date-option-container');
  }

  dateButtonFor(offsetDays = 0): Locator {
    // Attribute selector, not `#id` — the id starts with a digit and is invalid as a CSS id.
    return this.page.locator(`button.date-option-container[id="${isoDate(offsetDays)}"]`);
  }

  activeDateId(): Promise<string | null> {
    return this.page.locator('button.date-option-container.active').first().getAttribute('id');
  }

  async selectDate(offsetDays: number) {
    await this.page.locator(`button.date-option-container[id="${isoDate(offsetDays)}"]`).click();
    await this.page.waitForTimeout(2000);
  }

  showtimeOptions(): Locator {
    return this.page.locator('.showtime-option-container');
  }

  /** Just the time labels, e.g. ["10:00AM", "12:30PM", ...]. */
  async showtimeLabels(): Promise<string[]> {
    return (await this.showtimeOptions().locator('.showtime').allInnerTexts())
      .map((t) => t.trim().replace(/\*$/, ''));
  }

  async showtimeMinutes(): Promise<number[]> {
    return (await this.showtimeLabels())
      .map(parse12h)
      .filter((v): v is number => v !== null);
  }

  /** Hall/experience labels, e.g. "ATMOS GETHA", "SCREENX", "STUDIO". */
  async showTypes(): Promise<string[]> {
    return (await this.showtimeOptions().locator('.show-type').allInnerTexts()).map((t) => t.trim());
  }

  async clickFirstShowtime() {
    await this.showtimeOptions().first().click();
    await this.page.waitForLoadState('domcontentloaded');
  }
}
