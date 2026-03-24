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

test.describe('Gaps', () => {
  test('gaps screen loads for authenticated user with household', async ({ page }) => {
    await page.goto('/(tabs)/gaps');
    // Should show gap analysis content, not redirect to sign-in
    await expect(page).not.toHaveURL(/sign-in/);
    // The seeded Rain Jacket staple should appear as a gap (0 items, target=1)
    await expect(page.getByText('Rain Jacket')).toBeVisible({ timeout: 10_000 });
  });

  test('gaps screen shows size label for gap', async ({ page }) => {
    await page.goto('/(tabs)/gaps');
    // Child is in 4T with look_ahead=2, so should see 4T/5T/6 gaps
    await expect(page.getByText(/4T|5T|6/)).toBeVisible({ timeout: 10_000 });
  });
});
