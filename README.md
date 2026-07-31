# E2E Tests (Playwright)

## Setup

```bash
cd playwright
npm install
npx playwright install   # downloads browser binaries
```

## Run

```bash
npm test              # all browsers, headless
npm run test:headed   # watch it drive a real browser
npm run test:ui       # interactive UI mode
npm run test:debug    # step-through debugger
npm run report        # open the last HTML report
npm run codegen       # record a test by clicking through the app
```

## Config

- Base URL comes from `BASE_URL` (defaults to `http://localhost:3000`):
  `BASE_URL=https://staging.example.com npm test`
- Specs live in `tests/`, named `*.spec.ts`.
- On failure: screenshot + video are kept; traces are captured on first retry.
- Once the app has a dev server, uncomment the `webServer` block in
  `playwright.config.ts` so tests boot it automatically.
