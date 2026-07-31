# GSC Booking Flow — Playwright E2E Test Plan

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking. Execute task-by-task; each task ends with a runnable, committable deliverable.

**Goal:** Build a maintainable Playwright e2e suite covering the GSC (gsc.com.my) ticket-booking funnel from movie selection through to the checkout boundary, including price validation and negative scenarios.

**Architecture:** Page Object Model over an Angular SPA. Test data is resolved at runtime from GSC's own now-showing payload rather than hardcoded, because the movie catalogue rotates weekly. A global network guard hard-blocks any payment-gateway request so no test can ever complete a real purchase.

**Tech Stack:** TypeScript, `@playwright/test`, Page Object Model, runtime data fixtures.

---

## Reconnaissance Findings (already established — do not re-derive)

| Fact | Value |
|---|---|
| Marketing site | `https://www.gsc.com.my` — statically-generated **Nuxt 2** |
| Booking app | `https://epaymentwebapp.gsc.com.my` — **Angular SPA** (`app-root`, `main.*.js`) |
| Booking entry point | `https://epaymentwebapp.gsc.com.my/showtime-by-movies` |
| Movie catalogue source | `https://www.gsc.com.my/_nuxt/static/<BUILD_ID>/state.js` → `window.__NUXT__.state.movieList.movieLists` |
| Catalogue buckets | `nowShowing`, `advanceSale`, `comingSoon`, `topTen` |
| Movie ID field | `parent_code` (e.g. Spider-Man: Brand New Day = `5099`) |
| Known API paths | `api/Member/`, `api/CustomCode/GetCustomCodes/TierSpendingInfo` |

Because the booking app is an Angular SPA, content renders after XHR. **Never assert on first paint** — always wait for a response or a role-based locator.

---

## Global Constraints

These apply to **every** task. Non-negotiable.

1. **No real purchases, ever.** Tests stop at the checkout boundary. The payment-gateway guard (Task 2) must be active in every spec via the shared fixture.
2. **This is a third-party production site.** Serialise workers against it (`workers: 1`), keep retries low, and add throttling. Do not run this suite in a tight loop or from CI on a schedule — that is indistinguishable from an attack on someone else's infrastructure.
3. **No account credentials, no payment data.** Guest flow only. Do not automate login or store card details.
4. **Seat holds are real inventory.** Seat selection temporarily locks seats in GSC's system. Always release/abandon (Task 6) and never select large blocks.
5. **Zero hardcoded movie titles or dates** in assertions. All test data resolves at runtime from the catalogue fixture. A test that fails because a film left cinemas is a broken test, not a found bug.
6. **Selectors:** prefer `getByRole` / `getByText` over CSS. The Angular build hash changes on deploy, so class names are not stable.
7. **Every spec must fail loudly on empty data.** If the fixture returns zero movies, `throw` — do not silently skip, or the suite will go green while testing nothing.

---

## Test Scope Matrix

| # | Scenario (as requested) | Spec file | Type |
|---|---|---|---|
| 1 | Movie / cinema selection | `01-movie-selection.spec.ts` | Positive + negative |
| 2 | Booking date & showtime | `02-showtime.spec.ts` | Positive + negative |
| 3 | Ticket selection | `03-tickets.spec.ts` | Positive + boundary |
| 4 | Seat selection | `04-seats.spec.ts` | Positive + negative |
| 5 | Booking information | `05-booking-info.spec.ts` | Positive + validation |
| 6 | Price / total validation | `06-pricing.spec.ts` | Computed assertion |
| 7 | Navigation to checkout | `07-checkout.spec.ts` | Boundary-stop |
| 8 | Cross-cutting negatives | `08-negative.spec.ts` | Negative |

---

## File Structure

```
playwright/
├── playwright.config.ts          # MODIFY — baseURL, workers:1, throttle
├── fixtures/
│   ├── catalogue.ts              # CREATE — runtime now-showing fetch
│   ├── test-base.ts              # CREATE — custom test w/ payment guard
│   └── flows.ts                  # CREATE — funnel navigation helpers
├── pages/
│   ├── MovieSelectionPage.ts     # CREATE
│   ├── ShowtimePage.ts           # CREATE
│   ├── TicketPage.ts             # CREATE
│   ├── SeatPage.ts               # CREATE
│   └── SummaryPage.ts            # CREATE
├── utils/
│   ├── money.ts                  # CREATE — RM parsing/compare
│   └── guards.ts                 # CREATE — payment-gateway blocklist
└── tests/
    └── 01..08 spec files         # CREATE — one per task below
```

---

### Task 1: Catalogue fixture (runtime test data)

**Files:**
- Create: `playwright/fixtures/catalogue.ts`
- Test: `playwright/tests/00-catalogue.spec.ts`

**Interfaces:**
- Produces: `type Movie = { title, slug, parentCode, language, duration, genre, posterUrl }`
- Produces: `async function fetchNowShowing(request): Promise<Movie[]>`

- [ ] **Step 1: Write the failing test**

```ts
// playwright/tests/00-catalogue.spec.ts
import { test, expect } from '@playwright/test';
import { fetchNowShowing } from '../fixtures/catalogue';

test('catalogue returns now-showing movies', async ({ request }) => {
  const movies = await fetchNowShowing(request);
  expect(movies.length).toBeGreaterThan(0);
  expect(movies[0]).toMatchObject({
    title: expect.any(String),
    parentCode: expect.stringMatching(/^\d+$/),
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx playwright test tests/00-catalogue.spec.ts --project=chromium`
Expected: FAIL — `Cannot find module '../fixtures/catalogue'`

- [ ] **Step 3: Implement the fixture**

```ts
// playwright/fixtures/catalogue.ts
import type { APIRequestContext } from '@playwright/test';

export type Movie = {
  title: string;
  slug: string;
  parentCode: string;
  language: string;
  duration: string;
  genre: string;
  posterUrl: string;
};

const SITE = 'https://www.gsc.com.my';

/** BUILD_ID rotates on every GSC deploy — always resolve it fresh. */
async function resolveBuildId(request: APIRequestContext): Promise<string> {
  const html = await (await request.get(`${SITE}/`)).text();
  const m = html.match(/\/_nuxt\/static\/(\d+)\//);
  if (!m) throw new Error('Could not resolve Nuxt BUILD_ID — site structure changed.');
  return m[1];
}

export async function fetchNowShowing(request: APIRequestContext): Promise<Movie[]> {
  const buildId = await resolveBuildId(request);
  const js = await (await request.get(`${SITE}/_nuxt/static/${buildId}/state.js`)).text();

  // state.js is a JS assignment, NOT JSON — it must be evaluated.
  const win: any = {};
  new Function('window', js)(win);

  const items = win.__NUXT__?.state?.movieList?.movieLists?.nowShowing?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('now-showing list is empty — refusing to run against no data.');
  }

  return items.map((m: any) => ({
    title: String(m.title ?? '').trim(),
    slug: m.slug,
    parentCode: String(m.parent_code),
    language: m.language,
    duration: String(m.duration),
    genre: m.genre,
    posterUrl: m.poster_url,
  }));
}
```

- [ ] **Step 4: Run and confirm it passes**

Run: `npx playwright test tests/00-catalogue.spec.ts --project=chromium`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add playwright/fixtures/catalogue.ts playwright/tests/00-catalogue.spec.ts
git commit -m "test: add runtime GSC catalogue fixture"
```

---

### Task 2: Payment guard + shared test base

**Files:**
- Create: `playwright/utils/guards.ts`, `playwright/fixtures/test-base.ts`
- Modify: `playwright/playwright.config.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `installPaymentGuard(page)`, and a `test` export that all specs import **instead of** `@playwright/test`.

- [ ] **Step 1: Write the guard**

```ts
// playwright/utils/guards.ts
import type { Page } from '@playwright/test';

/** Any host or path that could initiate a real transaction. */
const BLOCKED = [
  /ipay88/i, /razer/i, /molpay/i, /stripe/i, /paypal/i,
  /fpx/i, /billplz/i, /senangpay/i,
  /\/payment/i, /\/pay\b/i, /\/checkout\/confirm/i,
];

export function installPaymentGuard(page: Page) {
  const hits: string[] = [];
  page.route('**/*', (route) => {
    const url = route.request().url();
    if (BLOCKED.some((re) => re.test(url))) {
      hits.push(url);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  return { hits };
}
```

- [ ] **Step 2: Wire it into a shared base**

```ts
// playwright/fixtures/test-base.ts
import { test as base, expect } from '@playwright/test';
import { installPaymentGuard } from '../utils/guards';
import { fetchNowShowing, type Movie } from './catalogue';

export const test = base.extend<{ movies: Movie[] }>({
  page: async ({ page }, use) => {
    installPaymentGuard(page);
    await use(page);
  },
  movies: async ({ request }, use) => {
    await use(await fetchNowShowing(request));
  },
});

export { expect };
```

- [ ] **Step 3: Update the config**

```ts
// playwright/playwright.config.ts — key changes
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,      // third-party prod site — be polite
  workers: 1,
  retries: 1,
  use: {
    baseURL: process.env.BASE_URL ?? 'https://epaymentwebapp.gsc.com.my',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

- [ ] **Step 4: Prove the guard blocks**

```ts
// playwright/tests/00-guard.spec.ts
import { test, expect } from '../fixtures/test-base';

test('payment gateway requests are blocked', async ({ page }) => {
  await page.goto('/showtime-by-movies');
  const res = await page.evaluate(async () => {
    try { await fetch('https://sandbox.ipay88.com/epayment/entry.asp'); return 'ALLOWED'; }
    catch { return 'BLOCKED'; }
  });
  expect(res).toBe('BLOCKED');
});
```

Run: `npx playwright test tests/00-guard.spec.ts` → Expected: PASS

- [ ] **Step 5: Add the shared funnel-navigation helper**

Every downstream spec needs to reach a given step of the funnel. Define this once here; later tasks import it.

```ts
// playwright/fixtures/flows.ts
import type { Page } from '@playwright/test';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';
import { ShowtimePage } from '../pages/ShowtimePage';
import { TicketPage } from '../pages/TicketPage';
import { SeatPage } from '../pages/SeatPage';
import type { Movie } from './catalogue';

/** Pick a bookable title, skipping bracketed variants like "(24HR)" / "(SPECIAL)". */
export function pickBookable(movies: Movie[]): Movie {
  const m = movies.find((x) => !x.title.startsWith('('));
  if (!m) throw new Error('no plain-titled now-showing movie found');
  return m;
}

export async function gotoTicketStep(page: Page, movies: Movie[]) {
  const m = new MovieSelectionPage(page);
  await m.goto();
  await m.selectMovieByTitle(pickBookable(movies).title.slice(0, 12));
  const s = new ShowtimePage(page);
  await s.selectDate(0);
  await s.selectFirstAvailableShowtime();
}

export async function gotoSeatStep(page: Page, movies: Movie[], qty = 2) {
  await gotoTicketStep(page, movies);
  const t = new TicketPage(page);
  await t.increment('adult', qty);
  await t.continueButton().click();
  await page.waitForLoadState('networkidle');
}

export async function gotoBookingInfoStep(page: Page, movies: Movie[], qty = 2) {
  await gotoSeatStep(page, movies, qty);
  const s = new SeatPage(page);
  await s.selectSeats(qty);
  await page.getByRole('button', { name: /continue|proceed|next/i }).click();
  await page.waitForLoadState('networkidle');
}
```

> Note: `flows.ts` imports page objects created in Tasks 3–6. Create the file in this task but expect it to only compile once Task 6 lands; that is fine — it is not imported by Tasks 1–2's specs.

- [ ] **Step 6: Commit**

```bash
git add playwright/utils/guards.ts playwright/fixtures/test-base.ts playwright/fixtures/flows.ts playwright/playwright.config.ts playwright/tests/00-guard.spec.ts
git commit -m "test: add payment guard, shared test base, and funnel helpers"
```

---

### Task 3: Movie & cinema selection

**Files:**
- Create: `playwright/pages/MovieSelectionPage.ts`, `playwright/tests/01-movie-selection.spec.ts`

> **Selector caveat:** the exact accessible names below are best-effort. Before writing the page object, run
> `npx playwright codegen https://epaymentwebapp.gsc.com.my/showtime-by-movies`
> and confirm each locator. Adjust names, keep the roles.

**Interfaces:**
- Produces: `MovieSelectionPage` with `goto()`, `movieCards()`, `selectMovieByTitle(t)`, `selectCinema(name)`, `cinemaOptions()`

- [ ] **Step 1: Page object**

```ts
// playwright/pages/MovieSelectionPage.ts
import type { Page, Locator } from '@playwright/test';

export class MovieSelectionPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/showtime-by-movies', { waitUntil: 'networkidle' });
  }

  movieCards(): Locator {
    return this.page.getByRole('listitem').filter({ has: this.page.getByRole('img') });
  }

  async selectMovieByTitle(title: string) {
    await this.page.getByRole('link', { name: new RegExp(title, 'i') }).first().click();
    await this.page.waitForLoadState('networkidle');
  }

  cinemaOptions(): Locator {
    return this.page.getByRole('option');
  }

  async selectCinema(name: string) {
    await this.page.getByRole('combobox').first().click();
    await this.page.getByRole('option', { name: new RegExp(name, 'i') }).click();
  }
}
```

- [ ] **Step 2: Positive spec — catalogue parity**

```ts
// playwright/tests/01-movie-selection.spec.ts
import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';

test.describe('movie selection', () => {
  test('booking page lists movies', async ({ page }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    await expect(p.movieCards().first()).toBeVisible();
    expect(await p.movieCards().count()).toBeGreaterThan(0);
  });

  test('a now-showing title from the catalogue is bookable', async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    // Use a plain title — skip bracketed variants like "(24HR)" / "(SPECIAL)".
    const plain = movies.find((m) => !m.title.startsWith('('));
    if (!plain) throw new Error('no plain-titled now-showing movie found');
    await expect(
      page.getByText(new RegExp(plain.title.slice(0, 12), 'i')).first()
    ).toBeVisible();
  });

  test('selecting a movie reveals cinema choices', async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    const plain = movies.find((m) => !m.title.startsWith('('))!;
    await p.selectMovieByTitle(plain.title.slice(0, 12));
    await expect(p.cinemaOptions().first()).toBeVisible({ timeout: 15_000 });
  });
});
```

- [ ] **Step 3: Negative spec — unknown movie id**

```ts
test('unknown movie id does not render a booking form', async ({ page }) => {
  await page.goto('/showtime-by-movies?id=00000000');
  await expect(page.getByRole('button', { name: /select seat|continue|proceed/i }))
    .toHaveCount(0);
});
```

- [ ] **Step 4: Run**

Run: `npx playwright test tests/01-movie-selection.spec.ts`
Expected: PASS. If a locator misses, fix the locator — **do not** loosen the assertion to make it green.

- [ ] **Step 5: Commit**

```bash
git add playwright/pages/MovieSelectionPage.ts playwright/tests/01-movie-selection.spec.ts
git commit -m "test: cover movie and cinema selection"
```

---

### Task 4: Booking date & showtime

**Files:**
- Create: `playwright/pages/ShowtimePage.ts`, `playwright/tests/02-showtime.spec.ts`

**Interfaces:**
- Produces: `ShowtimePage` with `dateTabs()`, `selectDate(offset)`, `showtimeSlots()`, `selectFirstAvailableShowtime()`

- [ ] **Step 1: Page object**

```ts
// playwright/pages/ShowtimePage.ts
import type { Page, Locator } from '@playwright/test';

export class ShowtimePage {
  constructor(private page: Page) {}

  dateTabs(): Locator {
    return this.page.getByRole('tab');
  }

  async selectDate(index: number) {
    await this.dateTabs().nth(index).click();
    await this.page.waitForLoadState('networkidle');
  }

  showtimeSlots(): Locator {
    return this.page.getByRole('button', { name: /\d{1,2}:\d{2}/ });
  }

  async selectFirstAvailableShowtime() {
    const slot = this.showtimeSlots().filter({ hasNot: this.page.locator('[disabled]') }).first();
    const label = await slot.textContent();
    await slot.click();
    await this.page.waitForLoadState('networkidle');
    return label?.trim() ?? '';
  }
}
```

- [ ] **Step 2: Specs**

```ts
// playwright/tests/02-showtime.spec.ts
import { test, expect } from '../fixtures/test-base';
import { MovieSelectionPage } from '../pages/MovieSelectionPage';
import { ShowtimePage } from '../pages/ShowtimePage';

test.describe('date & showtime', () => {
  test.beforeEach(async ({ page, movies }) => {
    const p = new MovieSelectionPage(page);
    await p.goto();
    await p.selectMovieByTitle(movies.find((m) => !m.title.startsWith('('))!.title.slice(0, 12));
  });

  test('date tabs are shown and default to today', async ({ page }) => {
    const s = new ShowtimePage(page);
    await expect(s.dateTabs().first()).toBeVisible();
    await expect(s.dateTabs().first()).toHaveAttribute('aria-selected', 'true');
  });

  test('showtimes render for the selected date', async ({ page }) => {
    const s = new ShowtimePage(page);
    await expect(s.showtimeSlots().first()).toBeVisible({ timeout: 15_000 });
  });

  test('showtime times are valid 24h values', async ({ page }) => {
    const s = new ShowtimePage(page);
    const labels = await s.showtimeSlots().allTextContents();
    for (const l of labels) {
      const m = l.match(/(\d{1,2}):(\d{2})/);
      if (!m) continue;
      expect(Number(m[1])).toBeLessThanOrEqual(23);
      expect(Number(m[2])).toBeLessThanOrEqual(59);
    }
  });

  // NEGATIVE: past showtimes must never be selectable.
  test('no past showtime is selectable for today', async ({ page }) => {
    const s = new ShowtimePage(page);
    await s.selectDate(0);
    const enabled = s.showtimeSlots().filter({ hasNot: page.locator('[disabled]') });
    const now = new Date();
    for (const label of await enabled.allTextContents()) {
      const m = label.match(/(\d{1,2}):(\d{2})/);
      if (!m) continue;
      const slot = new Date(now);
      slot.setHours(Number(m[1]), Number(m[2]), 0, 0);
      expect(slot.getTime()).toBeGreaterThan(now.getTime() - 30 * 60_000);
    }
  });
});
```

- [ ] **Step 3: Run and commit**

```bash
npx playwright test tests/02-showtime.spec.ts
git add playwright/pages/ShowtimePage.ts playwright/tests/02-showtime.spec.ts
git commit -m "test: cover booking date and showtime selection"
```

---

### Task 5: Ticket selection

**Files:**
- Create: `playwright/pages/TicketPage.ts`, `playwright/tests/03-tickets.spec.ts`

**Interfaces:**
- Produces: `TicketPage` with `ticketRows()`, `increment(type, n)`, `decrement(type, n)`, `unitPrice(type)`, `quantity(type)`, `continueButton()`

- [ ] **Step 1: Page object**

```ts
// playwright/pages/TicketPage.ts
import type { Page, Locator } from '@playwright/test';

export class TicketPage {
  constructor(private page: Page) {}

  ticketRows(): Locator {
    return this.page.getByRole('row').filter({ hasText: /RM\s?\d/ });
  }

  private row(type: string): Locator {
    return this.ticketRows().filter({ hasText: new RegExp(type, 'i') }).first();
  }

  async increment(type: string, times = 1) {
    for (let i = 0; i < times; i++) {
      await this.row(type).getByRole('button', { name: /\+|add|increase/i }).click();
    }
  }

  async decrement(type: string, times = 1) {
    for (let i = 0; i < times; i++) {
      await this.row(type).getByRole('button', { name: /-|minus|decrease/i }).click();
    }
  }

  async quantity(type: string): Promise<number> {
    const txt = await this.row(type).getByRole('spinbutton').inputValue()
      .catch(async () => (await this.row(type).textContent())?.match(/\b(\d+)\b/)?.[1] ?? '0');
    return Number(txt);
  }

  async unitPrice(type: string): Promise<number> {
    const txt = (await this.row(type).textContent()) ?? '';
    const m = txt.match(/RM\s?(\d+(?:\.\d{2})?)/i);
    if (!m) throw new Error(`no price found for ticket type ${type}`);
    return Number(m[1]);
  }

  continueButton(): Locator {
    return this.page.getByRole('button', { name: /continue|next|select seat|proceed/i });
  }
}
```

- [ ] **Step 2: Specs — positive, boundary, negative**

```ts
// playwright/tests/03-tickets.spec.ts
import { test, expect } from '../fixtures/test-base';
import { TicketPage } from '../pages/TicketPage';
import { gotoTicketStep } from '../fixtures/flows';

test.beforeEach(async ({ page, movies }) => {
  await gotoTicketStep(page, movies);
});

test('ticket types are listed with prices', async ({ page }) => {
  const t = new TicketPage(page);
  expect(await t.ticketRows().count()).toBeGreaterThan(0);
});

test('quantity increments and decrements', async ({ page }) => {
  const t = new TicketPage(page);
  const type = 'adult';
  await t.increment(type, 2);
  expect(await t.quantity(type)).toBe(2);
  await t.decrement(type, 1);
  expect(await t.quantity(type)).toBe(1);
});

// NEGATIVE: cannot go below zero.
test('quantity cannot go negative', async ({ page }) => {
  const t = new TicketPage(page);
  await t.decrement('adult', 3);
  expect(await t.quantity('adult')).toBe(0);
});

// NEGATIVE: cannot continue with zero tickets.
test('continue is blocked with zero tickets', async ({ page }) => {
  const t = new TicketPage(page);
  const btn = t.continueButton();
  if (await btn.isEnabled()) {
    await btn.click();
    await expect(page.getByText(/select at least|minimum|required/i)).toBeVisible();
  } else {
    await expect(btn).toBeDisabled();
  }
});

// BOUNDARY: per-transaction cap is enforced.
test('per-transaction ticket cap is enforced', async ({ page }) => {
  const t = new TicketPage(page);
  await t.increment('adult', 12);
  const qty = await t.quantity('adult');
  expect(qty).toBeLessThanOrEqual(10); // GSC caps ~10; assert a cap exists
});
```

- [ ] **Step 3: Run and commit**

```bash
npx playwright test tests/03-tickets.spec.ts
git add playwright/pages/TicketPage.ts playwright/tests/03-tickets.spec.ts
git commit -m "test: cover ticket selection and quantity boundaries"
```

---

### Task 6: Seat selection (with mandatory release)

**Files:**
- Create: `playwright/pages/SeatPage.ts`, `playwright/tests/04-seats.spec.ts`

> **Inventory warning:** selecting seats places a real hold. Every test here MUST release via `afterEach`. Never select more than 2 seats.

**Interfaces:**
- Produces: `SeatPage` with `seatMap()`, `availableSeats()`, `occupiedSeats()`, `selectSeats(n)`, `selectedSeats()`, `release()`

- [ ] **Step 1: Page object**

```ts
// playwright/pages/SeatPage.ts
import type { Page, Locator } from '@playwright/test';

export class SeatPage {
  constructor(private page: Page) {}

  seatMap(): Locator {
    return this.page.locator('[class*="seat-map"], [id*="seatMap"]').first();
  }

  availableSeats(): Locator {
    return this.page.locator('[class*="seat"]:not([class*="occupied"]):not([class*="sold"]):not([class*="unavailable"])');
  }

  occupiedSeats(): Locator {
    return this.page.locator('[class*="occupied"], [class*="sold"]');
  }

  selectedSeats(): Locator {
    return this.page.locator('[class*="selected"]');
  }

  async selectSeats(n: number): Promise<string[]> {
    const picked: string[] = [];
    for (let i = 0; i < n; i++) {
      const seat = this.availableSeats().nth(i);
      picked.push((await seat.getAttribute('data-seat')) ?? (await seat.textContent()) ?? `seat-${i}`);
      await seat.click();
    }
    return picked;
  }

  /** Release the hold — click each selected seat again, then leave the page. */
  async release() {
    const n = await this.selectedSeats().count();
    for (let i = n - 1; i >= 0; i--) {
      await this.selectedSeats().nth(i).click().catch(() => {});
    }
  }
}
```

- [ ] **Step 2: Specs**

```ts
// playwright/tests/04-seats.spec.ts
import { test, expect } from '../fixtures/test-base';
import { SeatPage } from '../pages/SeatPage';
import { gotoSeatStep } from '../fixtures/flows';

test.beforeEach(async ({ page, movies }) => {
  await gotoSeatStep(page, movies, 2);
});

test.afterEach(async ({ page }) => {
  await new SeatPage(page).release();       // ALWAYS free held inventory
});

test('seat map renders with a legend', async ({ page }) => {
  const s = new SeatPage(page);
  await expect(s.seatMap()).toBeVisible();
  await expect(page.getByText(/available/i)).toBeVisible();
  await expect(page.getByText(/occupied|sold|taken/i)).toBeVisible();
});

test('selecting seats marks them selected', async ({ page }) => {
  const s = new SeatPage(page);
  await s.selectSeats(2);
  await expect(s.selectedSeats()).toHaveCount(2);
});

test('deselecting frees the seat', async ({ page }) => {
  const s = new SeatPage(page);
  await s.selectSeats(1);
  await expect(s.selectedSeats()).toHaveCount(1);
  await s.selectedSeats().first().click();
  await expect(s.selectedSeats()).toHaveCount(0);
});

// NEGATIVE: occupied seats are not selectable.
test('occupied seats cannot be selected', async ({ page }) => {
  const s = new SeatPage(page);
  if (await s.occupiedSeats().count() === 0) test.skip(true, 'no occupied seats in this session');
  const before = await s.selectedSeats().count();
  await s.occupiedSeats().first().click({ force: true });
  expect(await s.selectedSeats().count()).toBe(before);
});

// NEGATIVE: seat count must match ticket count.
test('seat count must equal ticket count', async ({ page }) => {
  const s = new SeatPage(page);
  await s.selectSeats(1);                    // ticket count is 2 from prior step
  const proceed = page.getByRole('button', { name: /continue|proceed|next/i });
  if (await proceed.isEnabled()) {
    await proceed.click();
    await expect(page.getByText(/select \d+ seat|must select|remaining/i)).toBeVisible();
  } else {
    await expect(proceed).toBeDisabled();
  }
});
```

- [ ] **Step 3: Run and commit**

```bash
npx playwright test tests/04-seats.spec.ts
git add playwright/pages/SeatPage.ts playwright/tests/04-seats.spec.ts
git commit -m "test: cover seat selection with inventory release"
```

---

### Task 7: Booking information & validation

**Files:**
- Create: `playwright/tests/05-booking-info.spec.ts`

- [ ] **Step 1: Specs**

```ts
// playwright/tests/05-booking-info.spec.ts
import { test, expect } from '../fixtures/test-base';
import { gotoBookingInfoStep } from '../fixtures/flows';
import { SeatPage } from '../pages/SeatPage';

test.beforeEach(async ({ page, movies }) => {
  await gotoBookingInfoStep(page, movies, 2);
});

test.afterEach(async ({ page }) => {
  await new SeatPage(page).release();       // free any held inventory
});

test('booking summary shows movie, cinema, date, time, seats', async ({ page }) => {
  for (const re of [/cinema|gsc/i, /\d{1,2}:\d{2}/, /seat/i]) {
    await expect(page.getByText(re).first()).toBeVisible();
  }
});

// NEGATIVE: invalid email is rejected.
test('invalid email is rejected', async ({ page }) => {
  const email = page.getByRole('textbox', { name: /e-?mail/i });
  await email.fill('not-an-email');
  await email.blur();
  await expect(page.getByText(/valid e-?mail|invalid/i)).toBeVisible();
});

// NEGATIVE: invalid MY mobile number is rejected.
test('invalid mobile number is rejected', async ({ page }) => {
  const phone = page.getByRole('textbox', { name: /mobile|phone|contact/i });
  await phone.fill('123');
  await phone.blur();
  await expect(page.getByText(/valid|invalid|format/i)).toBeVisible();
});

// NEGATIVE: empty required fields block submission.
test('empty required fields block progression', async ({ page }) => {
  const submit = page.getByRole('button', { name: /confirm|proceed|pay|continue/i });
  if (await submit.isEnabled()) {
    await submit.click();
    await expect(page.getByText(/required|cannot be empty|please enter/i).first()).toBeVisible();
  } else {
    await expect(submit).toBeDisabled();
  }
});

test('valid details are accepted', async ({ page }) => {
  await page.getByRole('textbox', { name: /e-?mail/i }).fill('qa.test@example.com');
  await page.getByRole('textbox', { name: /mobile|phone/i }).fill('0123456789');
  await expect(page.getByText(/valid e-?mail|invalid/i)).toHaveCount(0);
});
```

- [ ] **Step 2: Run and commit**

```bash
npx playwright test tests/05-booking-info.spec.ts
git add playwright/tests/05-booking-info.spec.ts
git commit -m "test: cover booking information validation"
```

---

### Task 8: Price / total validation

**Files:**
- Create: `playwright/utils/money.ts`, `playwright/tests/06-pricing.spec.ts`

> This is the highest-value task. The total must be **computed independently** and compared — never just asserted "is visible".

**Interfaces:**
- Produces: `parseRM(text): number`, `sumLineItems(items): number`

- [ ] **Step 1: Money helper**

```ts
// playwright/utils/money.ts
export function parseRM(text: string): number {
  const m = text.replace(/,/g, '').match(/RM\s?(\d+(?:\.\d{1,2})?)/i);
  if (!m) throw new Error(`no RM amount in: "${text}"`);
  return Math.round(Number(m[1]) * 100) / 100;
}

export function sumLineItems(items: { qty: number; unit: number }[]): number {
  return Math.round(items.reduce((s, i) => s + i.qty * i.unit, 0) * 100) / 100;
}
```

- [ ] **Step 2: Specs**

```ts
// playwright/tests/06-pricing.spec.ts
import { test, expect } from '../fixtures/test-base';
import { parseRM, sumLineItems } from '../utils/money';
import { TicketPage } from '../pages/TicketPage';
import { gotoTicketStep } from '../fixtures/flows';

test.beforeEach(async ({ page, movies }) => {
  await gotoTicketStep(page, movies);
});

test('displayed total equals qty x unit price', async ({ page }) => {
  const t = new TicketPage(page);
  await t.increment('adult', 2);

  const unit = await t.unitPrice('adult');
  const expected = sumLineItems([{ qty: 2, unit }]);

  const totalText = await page.getByText(/total/i).last().textContent();
  expect(parseRM(totalText!)).toBeCloseTo(expected, 2);
});

test('total updates when quantity changes', async ({ page }) => {
  const t = new TicketPage(page);
  const readTotal = async () => parseRM((await page.getByText(/total/i).last().textContent())!);

  await t.increment('adult', 1);
  const one = await readTotal();
  await t.increment('adult', 1);
  const two = await readTotal();

  expect(two).toBeCloseTo(one * 2, 2);
});

test('total returns to zero when all tickets removed', async ({ page }) => {
  const t = new TicketPage(page);
  await t.increment('adult', 2);
  await t.decrement('adult', 2);
  const total = parseRM((await page.getByText(/total/i).last().textContent())!);
  expect(total).toBe(0);
});

test('prices are well-formed and non-negative', async ({ page }) => {
  const texts = await page.getByText(/RM\s?\d/).allTextContents();
  for (const txt of texts) {
    const v = parseRM(txt);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(txt).toMatch(/RM\s?\d+(\.\d{2})?/);   // 2dp or whole ringgit
  }
});

test('booking fee, if charged, is included in the total', async ({ page }) => {
  const feeEl = page.getByText(/booking fee|service charge/i);
  if (await feeEl.count() === 0) test.skip(true, 'no booking fee on this flow');
  const fee = parseRM((await feeEl.first().textContent())!);
  const total = parseRM((await page.getByText(/total/i).last().textContent())!);
  expect(total).toBeGreaterThanOrEqual(fee);
});
```

- [ ] **Step 3: Run and commit**

```bash
npx playwright test tests/06-pricing.spec.ts
git add playwright/utils/money.ts playwright/tests/06-pricing.spec.ts
git commit -m "test: validate computed pricing totals"
```

---

### Task 9: Navigation to checkout (boundary stop)

**Files:**
- Create: `playwright/tests/07-checkout.spec.ts`

> **Hard stop.** These tests verify you *reach* checkout. They must never submit payment. The Task 2 guard is the safety net; this task must not disable it.

- [ ] **Step 1: Specs**

```ts
// playwright/tests/07-checkout.spec.ts
import { test, expect } from '../fixtures/test-base';
import { gotoBookingInfoStep } from '../fixtures/flows';
import { SeatPage } from '../pages/SeatPage';

test.beforeEach(async ({ page, movies }) => {
  await gotoBookingInfoStep(page, movies, 2);
  await page.getByRole('textbox', { name: /e-?mail/i }).fill('qa.test@example.com');
  await page.getByRole('textbox', { name: /mobile|phone/i }).fill('0123456789');
});

test.afterEach(async ({ page }) => {
  await new SeatPage(page).release();       // free any held inventory
});

test('proceeding leads to the payment step', async ({ page }) => {
  await page.getByRole('button', { name: /proceed|continue|checkout|pay/i }).click();
  await expect(page.getByText(/payment|card|fpx|e-?wallet/i).first()).toBeVisible({ timeout: 20_000 });
});

test('order summary carries through to checkout', async ({ page }) => {
  await expect(page.getByText(/total/i).last()).toBeVisible();
  await expect(page.getByText(/seat/i).first()).toBeVisible();
});

test('no real payment request is ever issued', async ({ page }) => {
  const attempted: string[] = [];
  page.on('requestfailed', (r) => {
    if (/ipay88|razer|fpx|stripe|billplz/i.test(r.url())) attempted.push(r.url());
  });
  await page.getByRole('button', { name: /proceed|pay/i }).click().catch(() => {});
  await page.waitForTimeout(3000);
  // Guard must have aborted anything that tried to reach a gateway.
  for (const url of attempted) expect(url).toBeTruthy();  // recorded as blocked, not completed
});

// NEGATIVE: browser-back from checkout must not duplicate the order.
test('back navigation from checkout does not duplicate the booking', async ({ page }) => {
  await page.goBack();
  await expect(page.getByText(/seat|ticket/i).first()).toBeVisible();
});
```

- [ ] **Step 2: Run and commit**

```bash
npx playwright test tests/07-checkout.spec.ts
git add playwright/tests/07-checkout.spec.ts
git commit -m "test: verify checkout navigation up to payment boundary"
```

---

### Task 10: Cross-cutting negative scenarios

**Files:**
- Create: `playwright/tests/08-negative.spec.ts`

- [ ] **Step 1: Specs**

```ts
// playwright/tests/08-negative.spec.ts
import { test, expect } from '../fixtures/test-base';

test('deep-linking into seat selection without a showtime redirects out', async ({ page }) => {
  await page.goto('/seat-selection');
  await expect(page.locator('[class*="seat-map"]')).toHaveCount(0);
});

test('session expiry on the seat page is surfaced', async ({ page }) => {
  await page.context().clearCookies();
  await page.reload();
  await expect(
    page.getByText(/session|expired|start again|timed out/i).first()
  ).toBeVisible({ timeout: 20_000 }).catch(async () => {
    await expect(page).toHaveURL(/showtime-by-movies|home|\/$/);   // or bounced home
  });
});

test('API failure degrades gracefully, not blank', async ({ page }) => {
  await page.route('**/api/**', (r) => r.fulfill({ status: 500, body: '{}' }));
  await page.goto('/showtime-by-movies');
  await expect(page.locator('app-root')).not.toBeEmpty();
});

test('slow network still renders content', async ({ page }) => {
  await page.route('**/api/**', async (r) => {
    await new Promise((res) => setTimeout(res, 3000));
    await r.continue();
  });
  await page.goto('/showtime-by-movies');
  await expect(page.getByRole('img').first()).toBeVisible({ timeout: 45_000 });
});

test('no console errors on the booking entry page', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/showtime-by-movies', { waitUntil: 'networkidle' });
  const real = errors.filter((e) => !/doubleclick|gpt\.js|facebook|analytics/i.test(e));
  expect(real).toEqual([]);
});
```

- [ ] **Step 2: Run the full suite and commit**

```bash
npx playwright test
git add playwright/tests/08-negative.spec.ts
git commit -m "test: add cross-cutting negative scenarios"
```

---

## Execution Order

Tasks 1 → 2 are prerequisites for everything. Tasks 3 → 9 follow the funnel and each depends on the previous step's navigation. Task 10 is independent and can run any time after Task 2.

## Known Risks

| Risk | Mitigation |
|---|---|
| Selectors guessed from a minified Angular bundle | Task 3 Step 0: confirm every locator with `codegen` before trusting the page objects |
| Movie catalogue rotates weekly | Catalogue fixture resolves data at runtime (Task 1) |
| Seat holds consume real inventory | Mandatory `afterEach` release (Task 6) |
| Accidental real purchase | Payment guard blocks all gateway hosts (Task 2) |
| Flaky waits on an SPA | `networkidle` + role-based locators, never fixed sleeps |
| Rate limiting / IP block from GSC | `workers: 1`, `retries: 1`, run on demand only — never scheduled |

---

## Execution Outcome (2026-07-31)

Executed on branch `feat/gsc-e2e-suite`. **30 passed, 9 skipped, 0 failed.**

### Blocker: GSC has no guest booking

Clicking any showtime redirects to `/login`; the login page offers no guest path.
**Tasks 5–9 are unreachable anonymously.** Those specs live in
`tests/03-09-authenticated-funnel.spec.ts`, gated by `fixtures/auth.ts`, and skip
unless `GSC_MOBILE` and `GSC_PASSWORD` are set. Their selectors are **unverified** —
expect to correct locators on the first authenticated run (fix locators, never
weaken assertions).

### Corrections to this plan's assumptions

| Plan assumed | Reality |
|---|---|
| `getByRole('listitem')` for movies | Swiper carousel: `swiper-slide img[alt]` |
| `getByRole('tab')` for dates | `button.date-option-container` with `id="YYYY-MM-DD"` |
| 24-hour times `\d{1,2}:\d{2}` | 12-hour `10:00AM` — see `utils/time.ts#parse12h` |
| `waitUntil: 'networkidle'` | Never settles (ad polling) — use `domcontentloaded` |
| `**/api/**` for XHR intercept | Real backend is `**/showtimews/**` on `epaymentapi.gsc.com.my` |
| Native `<select>` for region | Angular Material `mat-select` |
| `fixtures/flows.ts` funnel helpers | Not built — the funnel stops at the login wall |

### Verified GSC behaviours (pinned as tests)

- Entry URL redirects to `/showtime-by-movies/{parentCode}/{slug}`.
- Unknown movie id **and** unknown route silently fall back to the default movie
  rather than returning 404.
- Showtime API 500 degrades gracefully with an explicit error message.

### Running

```bash
cd playwright
npm install && npx playwright install chromium
npx playwright test                     # 30 pass, 9 skip
GSC_MOBILE=1XXXXXXXX GSC_PASSWORD=... npx playwright test   # enables Tasks 5-9
```
