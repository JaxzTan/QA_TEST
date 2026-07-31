# E2E Tests (Playwright) — GSC booking flow

Targets the live GSC booking app at `https://epaymentwebapp.gsc.com.my` (Angular SPA).
Test data is resolved at runtime from GSC's own now-showing catalogue, so no movie
title or date is ever hardcoded.

## Setup

```bash
npm install
npx playwright install chromium
```

## Run

```bash
npm test              # 30 pass, 9 skip (auth-gated)
npm run test:headed   # watch it drive a real browser
npm run test:ui       # interactive UI mode
npm run report        # open the last HTML report
```

## Skipped: login and money specs

By request, everything that logs in or asserts on payment amounts is **skipped**:

| Skipped | Where |
|---|---|
| Ticket / seat / booking-info / pricing / checkout (9 tests) | `tests/03-09-authenticated-funnel.spec.ts` |
| `parseRM` / `sumLineItems` unit tests (2 tests) | `tests/00-money.spec.ts` |

The files are retained, not deleted. To re-enable the funnel specs, remove the
`test.skip(true, ...)` line and restore the credential gate:

```ts
test.skip(!AUTH_CONFIGURED, AUTH_SKIP_REASON);   // needs GSC_MOBILE + GSC_PASSWORD
```

Note their selectors were never verified — GSC has **no guest booking**, so that DOM
could not be observed. Expect to fix locators on the first authenticated run.
Fix the locators; do not weaken the assertions.

## Safety

- `utils/guards.ts` blocks every payment-gateway host on every test via the shared
  fixture. No run can complete a purchase.
- `workers: 1`, `retries: 1`. This hits GSC production — run on demand, never on a
  schedule and never in parallel.
- Seat selection holds real inventory; the authenticated specs release seats in
  `afterEach`.

## Layout

| Path | Purpose |
|---|---|
| `fixtures/catalogue.ts` | Resolves now-showing movies at runtime from the Nuxt payload |
| `fixtures/test-base.ts` | Shared `test` — installs the payment guard, exposes `movies` |
| `fixtures/auth.ts` | Login helper + skip gate for the authenticated funnel |
| `pages/` | Page objects (`MovieSelectionPage`, `ShowtimePage`) |
| `utils/time.ts` | 12-hour showtime parsing, ISO date ids |
| `utils/money.ts` | RM parsing and line-item totals |

## Gotchas confirmed against the live site

- `networkidle` **never settles** (ad/analytics polling) — always use
  `domcontentloaded` plus an explicit locator wait.
- `/showtime-by-movies` auto-redirects to `/showtime-by-movies/{parentCode}/{slug}`.
- Showtimes are 12-hour (`10:00AM`); date buttons carry `id="YYYY-MM-DD"`.
- The real data API is `epaymentapi.gsc.com.my/showtimews/service.asmx/*` —
  intercepting `**/api/**` matches nothing.
