import { createClient } from '@supabase/supabase-js';
import { Page } from '@playwright/test';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const TEST_EMAIL = process.env.TEST_USER_EMAIL ?? 'test@nextsize-local.dev';
const TEST_PASSWORD = process.env.TEST_USER_PASSWORD ?? 'TestPassword123!';

export async function createTestUser() {
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Try to create; if exists, that's fine
  await admin.auth.admin.createUser({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });

  // Sign in to get session
  const { data, error } = await admin.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
  });
  if (error || !data.session) throw new Error(`Test auth failed: ${error?.message}`);
  return data.session;
}

export async function injectSession(page: Page, session: { access_token: string; refresh_token: string }) {
  // Inject Supabase session into browser storage so the app treats user as signed in
  const storageKey = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
  await page.addInitScript(({ key, value }) => {
    localStorage.setItem(key, value);
  }, { key: storageKey, value: JSON.stringify(session) });
}

export async function cleanupTestUser() {
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data } = await admin.auth.admin.listUsers();
  const user = data.users.find((u) => u.email === TEST_EMAIL);
  if (user) await admin.auth.admin.deleteUser(user.id);
}
