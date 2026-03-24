/**
 * Gender feature — E2E tests
 *
 * FLAGS.GENDER is false by default, so the gender field must NOT appear in the
 * UI until the flag is flipped. These tests verify the gating behaviour and
 * document what to expect once the flag is enabled.
 */
import { test, expect } from '@playwright/test';
import { createTestUser, injectSession } from './helpers/auth';
import { seedTestHousehold, cleanupTestHousehold } from './helpers/seed';

let householdId: string;
let session: any;

test.beforeAll(async () => {
  session = await createTestUser();
  const seeded = await seedTestHousehold(session.user.id);
  householdId = seeded.household.id;
});

test.afterAll(async () => {
  if (householdId) await cleanupTestHousehold(householdId);
});

test.beforeEach(async ({ page }) => {
  await injectSession(page, session);
});

test.describe('Gender field — flag OFF (default)', () => {
  test('Log Item modal does not show a gender selector', async ({ page }) => {
    await page.goto('/(tabs)/inventory');
    await page.getByText('+ Log item').click();
    await expect(page.getByText('Log Item')).toBeVisible();

    // Gender label must not be present when flag is off
    await expect(page.getByText('Gender')).not.toBeVisible();

    // Condition field should still be present (sanity check we're in the right modal)
    await expect(page.getByText('Condition')).toBeVisible();
  });
});

/**
 * When FLAGS.GENDER is enabled, uncomment and run these tests.
 *
 * test.describe('Gender field — flag ON', () => {
 *   test('Log Item modal shows Girls / Boys / Unisex pills', async ({ page }) => {
 *     await page.goto('/(tabs)/inventory');
 *     await page.getByText('+ Log item').click();
 *     await expect(page.getByText('Gender')).toBeVisible();
 *     await expect(page.getByText('Girls')).toBeVisible();
 *     await expect(page.getByText('Boys')).toBeVisible();
 *     await expect(page.getByText('Unisex')).toBeVisible();
 *     await expect(page.getByText('Any')).toBeVisible();
 *   });
 *
 *   test('selecting a gender pill highlights it and persists on save', async ({ page }) => {
 *     await page.goto('/(tabs)/inventory');
 *     await page.getByText('+ Log item').click();
 *     await page.getByText('Girls').click();
 *     // Select required fields (item type, size, brand, source, condition)
 *     // ... then save and verify the item appears with the correct gender tag
 *   });
 * });
 */
