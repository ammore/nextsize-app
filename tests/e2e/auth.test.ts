import { test, expect } from '@playwright/test';

test.describe('Auth', () => {
  test('unauthenticated user is redirected to sign-in', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/sign-in/);
    await expect(page.getByText('Next Size')).toBeVisible();
  });

  test('sign-in page shows email input and send button', async ({ page }) => {
    await page.goto('/(auth)/sign-in');
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
    await expect(page.getByText('Send sign-in link')).toBeVisible();
  });
});
