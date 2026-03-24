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

test.describe('Settings', () => {
  test('settings screen shows household name', async ({ page }) => {
    await page.goto('/(tabs)/settings');
    await expect(page.getByText('Test Household')).toBeVisible({ timeout: 10_000 });
  });

  test('settings screen shows child name', async ({ page }) => {
    await page.goto('/(tabs)/settings');
    await expect(page.getByText('Test Child')).toBeVisible({ timeout: 10_000 });
  });

  test('invite member button generates a link', async ({ page }) => {
    await page.goto('/(tabs)/settings');
    await page.getByText('Invite a member').click();
    await expect(page.getByText('Invite link')).toBeVisible({ timeout: 10_000 });
  });
});
