import { test, expect, Page } from '@playwright/test';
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

test.describe('Inventory', () => {
  test('inventory screen loads and shows empty state or items', async ({ page }) => {
    await page.goto('/(tabs)/inventory');
    // Either shows empty state or item list
    const hasEmpty = await page.getByText('No items yet').isVisible().catch(() => false);
    const hasList = await page.locator('[data-testid="inventory-list"]').isVisible().catch(() => false);
    expect(hasEmpty || hasList).toBe(true);
  });

  test('can open log item modal', async ({ page }) => {
    await page.goto('/(tabs)/inventory');
    await page.getByText('+ Log item').click();
    await expect(page.getByText('Log Item')).toBeVisible();
  });
});
