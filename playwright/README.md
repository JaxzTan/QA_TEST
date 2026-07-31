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

## Authenticated specs

GSC has **no guest booking** — clicking a showtime redirects to `/login`. The ticket,
seat, booking-info, pricing and checkout specs therefore skip by default. Enable them
with a **throwaway** account (never a personal one with saved cards):

```bash
GSC_MOBILE=1XXXXXXXX GSC_PASSWORD=... npm test
```

Their selectors are unverified — expect to fix locators on the first authenticated run.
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
