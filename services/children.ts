import { supabase } from '../lib/supabase';
import { Child } from '../types';

export async function getChildren(householdId: string): Promise<Child[]> {
  const { data, error } = await supabase
    .from('child')
    .select('*')
    .eq('household_id', householdId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function addChild(child: Omit<Child, 'id'>): Promise<Child> {
  const { data, error } = await supabase
    .from('child')
    .insert(child)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateChild(id: string, patch: Partial<Child>): Promise<Child> {
  const { data, error } = await supabase
    .from('child')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteChild(id: string): Promise<void> {
  const { error } = await supabase.from('child').delete().eq('id', id);
  if (error) throw error;
}
