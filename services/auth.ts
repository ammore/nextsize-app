import { apiFetch, API_URL, clearStoredToken, getStoredToken, setStoredToken } from '../lib/api';

export interface MeResponse {
  user: { id: string; email: string; name: string };
  household: { id: string; name: string; plan: 'free' | 'pro' } | null;
}

export async function signInWithPassword(email: string, password: string) {
  const res = await fetch(`${API_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error || 'Invalid email or password');
  }
  const token = res.headers.get('set-auth-token') || data?.token;
  if (!token) throw new Error('Sign-in succeeded but no session token was returned');
  await setStoredToken(token);
  return data;
}

export async function signUpWithPassword(email: string, password: string, name: string) {
  const res = await fetch(`${API_URL}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name: name.trim() || email.split('@')[0] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error || 'Could not create account');
  }
  const token = res.headers.get('set-auth-token') || data?.token;
  if (!token) throw new Error('Sign-up succeeded but no session token was returned');
  await setStoredToken(token);
  return data;
}

export async function signOut() {
  try {
    await apiFetch('/api/auth/sign-out', { method: 'POST' });
  } catch {
    // Always clear local token even if server session already expired
  }
  await clearStoredToken();
}

export async function getSession() {
  const token = await getStoredToken();
  if (!token) return null;
  const me = await getMe();
  return { token, user: me.user };
}

export async function getMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/api/me');
}

export async function createHousehold(name: string, _userId?: string) {
  const data = await apiFetch<{ household: { id: string; name: string; plan: string } }>(
    '/api/households',
    {
      method: 'POST',
      body: JSON.stringify({ name }),
    }
  );
  return data.household;
}

export async function getHousehold(_userId?: string) {
  const me = await getMe();
  return me.household;
}

export async function createInvite(): Promise<{ token: string; expiresAt: string }> {
  return apiFetch<{ token: string; expiresAt: string }>('/api/households/invites', {
    method: 'POST',
  });
}

export async function acceptInvite(token: string, _userId?: string) {
  const data = await apiFetch<{ householdId: string }>(
    `/api/households/invites/${encodeURIComponent(token)}/accept`,
    { method: 'POST' }
  );
  return data.householdId;
}
