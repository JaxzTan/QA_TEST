import type { Page, Locator } from '@playwright/test';

/**
 * Booking entry: https://epaymentwebapp.gsc.com.my/showtime-by-movies
 *
 * Confirmed against the live DOM:
 *  - The bare URL AUTO-REDIRECTS to the first movie:
 *      /showtime-by-movies/{parentCode}/{url-encoded-slug}
 *  - Movies are a Swiper carousel (`swiper-slide > img[alt]`), NOT a list.
 *  - Cinemas are Angular Material accordion panels grouped by region.
 *  - `networkidle` NEVER settles here (ads/analytics poll) — use domcontentloaded.
 */
export class MovieSelectionPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/showtime-by-movies', { waitUntil: 'domcontentloaded' });
    await this.movieSlides().first().waitFor({ state: 'visible', timeout: 30_000 });
  }

  /** Poster images inside the carousel — one per bookable movie. */
  movieSlides(): Locator {
    return this.page.locator('swiper-slide img[alt]');
  }

  async movieTitles(): Promise<string[]> {
    return (await this.movieSlides().evaluateAll((els) =>
      els.map((e) => (e as HTMLImageElement).alt.trim()),
    )).filter(Boolean);
  }

  async selectMovieByIndex(i: number) {
    await this.movieSlides().nth(i).click();
    await this.page.waitForTimeout(1500);
  }

  /** The active movie is identified by parentCode in the URL. */
  async currentParentCode(): Promise<string | null> {
    return this.page.url().match(/\/showtime-by-movies\/(\d+)\//)?.[1] ?? null;
  }

  /** Region dropdown (Angular Material select, not a native <select>). */
  regionFilter(): Locator {
    return this.page.locator('mat-select').first();
  }

  /** One expansion panel per cinema, titled "Region - Cinema Name". */
  cinemaPanels(): Locator {
    return this.page.locator('mat-expansion-panel-header');
  }

  async cinemaNames(): Promise<string[]> {
    return (await this.cinemaPanels().allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  }
}
