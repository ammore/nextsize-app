import { test, expect } from '@playwright/test';
import { createTestUser, injectSession } from './helpers/auth';
import { seedTestHousehold, cleanupTestHousehold } from './helpers/seed';
import { createClient } from '@supabase/supabase-js';

const admin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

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

test.describe('Feedback', () => {
  test('settings shows a Report a problem button', async ({ page }) => {
    await page.goto('/(tabs)/settings');
    await expect(page.getByText('Report a problem')).toBeVisible({ timeout: 10_000 });
  });

  test('submitting feedback writes a row to tester_feedback', async ({ page }) => {
    await page.goto('/(tabs)/settings');
    await page.getByText('Report a problem').click();

    const message = `playwright feedback test ${Date.now()}`;
    await page.getByPlaceholder(/voice logging crashed/i).fill(message);
    await page.getByText('Send', { exact: true }).click();

    await expect(page.getByText('Thanks for the report')).toBeVisible({ timeout: 10_000 });

    const { data } = await admin
      .from('tester_feedback')
      .select('message, user_id, household_id, platform')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(1);

    expect(data).toHaveLength(1);
    expect(data![0].message).toBe(message);
    expect(data![0].household_id).toBe(householdId);
    expect(data![0].platform).toBe('web');
  });

  test('empty message shows a validation error and does not send', async ({ page }) => {
    await page.goto('/(tabs)/settings');
    await page.getByText('Report a problem').click();
    await page.getByText('Send', { exact: true }).click();
    await expect(page.getByText(/describe what happened/i)).toBeVisible({ timeout: 5_000 });
  });
});
