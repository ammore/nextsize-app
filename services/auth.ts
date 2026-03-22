import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

export async function signInWithMagicLink(email: string) {
  const redirectTo = Platform.OS === 'web'
    ? window.location.origin
    : 'nextsize://auth/callback';

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: redirectTo },
  });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function createHousehold(name: string, userId: string) {
  const { data: householdId, error } = await supabase.rpc('create_household_for_user', {
    p_name: name,
    p_user_id: userId,
  });
  if (error) throw error;

  return { id: householdId as string };
}

export async function getHousehold(userId: string) {
  const { data, error } = await supabase
    .from('household_member')
    .select('household_id, household(id, name, plan)')
    .eq('user_id', userId)
    .single();
  if (error) return null;
  return data?.household ?? null;
}

export async function acceptInvite(token: string, userId: string) {
  const { data: invite, error: iError } = await supabase
    .from('household_invite')
    .select()
    .eq('token', token)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString())
    .single();
  if (iError || !invite) throw new Error('Invalid or expired invite');

  const { error: mError } = await supabase
    .from('household_member')
    .insert({ household_id: invite.household_id, user_id: userId });
  if (mError) throw mError;

  await supabase
    .from('household_invite')
    .update({ accepted_at: new Date().toISOString() })
    .eq('id', invite.id);

  return invite.household_id;
}
