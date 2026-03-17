import { supabase } from '../lib/supabase';
import { Item } from '../types';

export async function getItems(householdId: string): Promise<Item[]> {
  const { data, error } = await supabase
    .from('item')
    .select('*')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function addItem(item: Omit<Item, 'id' | 'created_at'>): Promise<Item> {
  const { data, error } = await supabase
    .from('item')
    .insert(item)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateItem(id: string, patch: Partial<Item>): Promise<Item> {
  const { data, error } = await supabase
    .from('item')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.from('item').delete().eq('id', id);
  if (error) throw error;
}
