# Conversation Record

Keypoints only. Newest entries appended at the bottom.

---

## 2026-07-31

- **Request:** Create `docs/record_conversation.md` and log the keypoints of every discussion from now on (keypoints only, not full transcript).
- **Request:** Create a `playwright/` folder at repo root for e2e testing.
- **Context:** Repo `QA_TEST` was empty apart from `LICENSE` and `README.md` — no `package.json`, no source code yet.
- **Decision:** Scaffold Playwright as a self-contained `playwright/` folder (own `package.json`, config, `tests/`, sample spec) so it stays independent of whatever app framework lands in the repo later.
- **Decision:** Dependencies not installed automatically — user runs `npm install && npx playwright install` inside `playwright/` when ready.

### GSC (gsc.com.my) API investigation

- **Question:** Does gsc.com.my expose an endpoint returning all currently-showing movies?
- **Finding:** No public/documented REST API. `/api/*`, `/graphql`, `/jsonapi` all 404. The Drupal CMS at `cms.gsc.com.my/api` (found in the JS bundle as `DRUPAL_API_BASE_URL`) is not publicly readable.
- **Finding:** Site is a **statically-generated Nuxt 2** app. All movie data is baked into a build-time Vuex payload at
  `https://www.gsc.com.my/_nuxt/static/<BUILD_ID>/state.js` → `window.__NUXT__.state.movieList.movieLists`.
- **Buckets available:** `nowShowing` (19), `advanceSale` (3), `comingSoon` (61), `topTen` (10), plus empty `internationalScreen`, `layarMalaysia`, `gethaLuxSuite`.
- **Item fields:** `title`, `slug`, `language`, `genre`, `duration`, `subtitle`, `parent_code` (movie ID), `poster_url`, `showtime_url`.
- **Retrieval is 2-step:** scrape `<BUILD_ID>` from homepage HTML (`/_nuxt/static/(\d+)/`), then fetch `state.js`. Verified working cold-start (build id `1785459730`).
- **Caveat:** `state.js` is a JS assignment, not JSON — must be eval'd, not `JSON.parse`d. BUILD_ID changes on every site rebuild, so never hardcode it.
- **Caveat:** Data is build-time, not live — showtimes/seat availability are NOT in it. Booking site `epaymentwebapp.gsc.com.my` is server-rendered ASP.NET with no client-side API to call.
- **Decision:** This is an unofficial, undocumented internal artifact — usable for e2e test fixtures, but treat as brittle and guard tests against shape changes.

### E2E test plan for GSC booking flow

- **Request:** Write `docs/plan.md` covering 8 scenarios — movie/cinema selection, date & showtime, ticket selection, seat selection, booking info, price/total validation, checkout navigation, and negative cases.
- **Recon:** Booking app `epaymentwebapp.gsc.com.my` is an **Angular SPA** (`app-root`, hashed `runtime/polyfills/vendor/main` bundles), not the Nuxt marketing site. Entry point `/showtime-by-movies`. Known API paths: `api/Member/`, `api/CustomCode/GetCustomCodes/TierSpendingInfo`.
- **Decision:** Page Object Model + runtime data fixture (catalogue resolved from the Nuxt payload) so no movie title or date is ever hardcoded — the catalogue rotates weekly.
- **Decision:** Mandatory **payment guard** (`page.route` blocklist on ipay88/razer/fpx/stripe/billplz/`/payment`) installed via a shared `test-base` fixture, so no test can complete a real purchase. Tests stop at the checkout boundary.
- **Decision:** Seat selection holds real inventory → every seat test has an `afterEach` release, max 2 seats.
- **Decision:** `workers: 1`, retries 1, on-demand runs only — this is a third-party production site, not our own env.
- **Decision:** Price validation must be **computed** (`qty x unit` compared to displayed total), not just "total is visible".
- **Decision:** Shared `fixtures/flows.ts` (`gotoTicketStep` / `gotoSeatStep` / `gotoBookingInfoStep`) so specs never start mid-funnel and the navigation chain isn't duplicated across 5 files.
- **Open risk:** Selectors were inferred from a minified Angular bundle — Task 3 requires confirming every locator with `npx playwright codegen` before trusting the page objects.

### Test runner dashboard (React frontend)

- **Request:** User is writing the e2e Playwright specs themselves; asked for a React frontend where a dashboard button triggers the automated test run and results "pop out" on the frontend once the run finishes.
- **Decision:** A browser can't spawn Playwright directly, so the design adds a small Node/Express backend (`server/`) between the dashboard and the Playwright CLI — the dashboard calls `POST /api/runs` to start a run and polls `GET /api/runs/:id` until it completes.
- **Decision:** Backend spawns `npx playwright test` inside the existing `playwright/` folder and reads the JSON report Playwright writes to disk (added a `json` reporter to `playwright/playwright.config.ts` for this), rather than parsing stdout.
- **Decision:** Only one run allowed in flight at a time (`POST /api/runs` returns `409` if one is active) to preserve the existing "never parallelise, never schedule" constraint on testing the real GSC site.
- **Decision:** `server/` and `dashboard/` (React + Vite + TS) are self-contained sibling folders with their own `package.json`, matching the existing independence pattern established for `playwright/`. Run history is in-memory only (no persistence) for this first version.
- **Output:** Full implementation plan written to `docs/superpowers/plans/2026-07-31-test-runner-dashboard.md` (10 tasks, TDD steps with Vitest/Supertest for the server and Vitest/React Testing Library for the dashboard).

### Plan execution — suite built and run

- **Request:** Execute `docs/plan.md`. Executed inline on branch `feat/gsc-e2e-suite`. **Result: 30 passed, 9 skipped, 0 failed.**
- **BLOCKER (scope change):** GSC has **no guest booking**. Clicking any showtime redirects to `/login`, and the login page offers no guest option. Tasks 5–9 (tickets, seats, booking info, pricing, checkout) are unreachable anonymously.
  - **Resolution:** those specs were still written, but gated behind `fixtures/auth.ts` — they skip unless `GSC_MOBILE` + `GSC_PASSWORD` are set. Their selectors are **unverified** and will need correction on the first authenticated run.
- **Plan selectors were wrong** — confirmed against the live DOM and corrected:
  - Movies are a **Swiper carousel** (`swiper-slide img[alt]`), not `role=listitem`.
  - Dates are `button.date-option-container` with `id="YYYY-MM-DD"` (stable, directly addressable), not `role=tab`.
  - Showtimes are `div.showtime-option-container[role=button]` with `.showtime` + `.show-type`.
  - Times are **12-hour** (`10:00AM`), not 24h — added `utils/time.ts#parse12h`.
  - UI is **Angular Material** (`mat-select`, `mat-expansion-panel`); cinemas are accordion panels grouped by region.
- **`networkidle` never settles** on this app (ad/analytics polling) — all navigation uses `domcontentloaded` + explicit locator waits. Nav timeout raised to 60s after real flakes at 30s.
- **Real backend found:** `https://epaymentapi.gsc.com.my/showtimews/service.asmx/getShowTimesByMovie_ParentChild_V2` (and `getEpaymentMovie_ParentChild`). The original plan's `**/api/**` intercept matched **nothing** — that test was false confidence and was rewritten against `**/showtimews/**`.
- **Behaviour findings (pinned as tests, not bugs filed):**
  - Unknown movie id *and* unknown route both **silently redirect** to the default movie (id 5099) instead of 404ing.
  - Showtime API 500 → GSC degrades correctly: "Showtimes listing could not be processed right now", navbar/footer intact.
- **Entry URL auto-redirects** `/showtime-by-movies` → `/showtime-by-movies/{parentCode}/{slug}`.

### Skipping login + money tests

- **Request:** Skip the tests that touch money and login.
- **Decision:** Marked skipped via `test.skip`, **not deleted** — files retained so they can be re-enabled by removing one line. Deleting would have thrown away unverified-but-written coverage for scenarios 3–7.
- **Skipped:** all 9 specs in `tests/03-09-authenticated-funnel.spec.ts` (login + tickets + seats + booking info + pricing + checkout), plus the 2 money-helper unit tests (`parseRM`, `sumLineItems`) in `tests/00-money.spec.ts`.
- **Kept deliberately (flagged to user):** the two login-*wall* negative tests in `08-negative.spec.ts` — they assert that booking requires login and that no guest path exists, without ever logging in. Also kept `00-guard.spec.ts` (payment-gateway blocker), which remains a safety net for any test that navigates.
- **Result: 28 passed, 11 skipped, 0 failed.**
