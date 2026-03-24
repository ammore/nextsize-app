# Next Size — Test Suite

## Overview

- **Unit tests** (`tests/unit/`) — pure logic, no network, no Supabase. Run fast with Jest/ts-jest.
- **E2E tests** (`tests/e2e/`) — full browser tests using Playwright against a running Expo web server.

---

## Install dependencies

```bash
npm install --save-dev jest ts-jest @types/jest @playwright/test dotenv
npx playwright install chromium
```

---

## Running unit tests

```bash
npm run test:unit
```

No environment variables needed. Tests cover:
- `lib/gapLogic.ts` — `computeGaps` and `getShoppingList`
- `lib/matchStaple.ts` — `bestMatchStaple`

---

## Running E2E tests

### 1. Set up environment variables

Copy `.env.test.example` to `.env.test` and fill in real values:

```bash
cp .env.test.example .env.test
```

| Variable                  | Description                                                        |
|---------------------------|--------------------------------------------------------------------|
| `SUPABASE_URL`            | Your Supabase project URL (e.g. `https://xyz.supabase.co`)        |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key — grants admin access to create/delete test data |
| `TEST_USER_EMAIL`         | Email for the ephemeral test user (default: `test@nextsize-local.dev`) |
| `TEST_USER_PASSWORD`      | Password for the test user (default: `TestPassword123!`)          |
| `BASE_URL`                | URL where the Expo web app is running (default: `http://localhost:8081`) |

> `.env.test` is git-ignored. Never commit it. Use `.env.test.example` for documentation.

### 2. Start the Expo web server

In a separate terminal:

```bash
npm run web
```

Wait until it says "Metro bundler ready" before running E2E tests.

### 3. Run the tests

```bash
# Load env vars, then run playwright
export $(cat .env.test | xargs) && npm run test:e2e
```

Or with dotenv-cli:

```bash
npx dotenv -e .env.test -- npx playwright test
```

### 4. Run a specific E2E file

```bash
export $(cat .env.test | xargs) && npx playwright test tests/e2e/auth.test.ts
```

---

## Running all tests

```bash
npm test
```

This runs `test:unit` then `test:e2e` sequentially.

---

## E2E test data lifecycle

Each E2E test file:
1. Creates a test user in Supabase (idempotent — safe to re-run)
2. Seeds a household, one child (4T, look_ahead=2), and one staple ("Rain Jacket")
3. Cleans up all seeded data in `afterAll`

The test user itself is **not** deleted automatically (it's shared across test runs for speed). To delete it, run `cleanupTestUser()` from `tests/e2e/helpers/auth.ts` manually or add a dedicated cleanup script.

---

## File map

```
tests/
  __mocks__/
    react-native.js          # Stub for Jest (pure logic tests don't need RN)
  unit/
    gapLogic.test.ts         # Tests for lib/gapLogic.ts (computeGaps, getShoppingList)
    matchStaple.test.ts      # Tests for lib/matchStaple.ts (bestMatchStaple)
  e2e/
    helpers/
      auth.ts                # createTestUser, injectSession, cleanupTestUser
      seed.ts                # seedTestHousehold, cleanupTestHousehold
    auth.test.ts             # Unauthenticated redirect, sign-in page UI
    inventory.test.ts        # Inventory screen loads, log item modal
    gaps.test.ts             # Gaps screen loads, shows size labels
    settings.test.ts         # Settings shows household/child name, invite link
  README.md                  # This file
```
