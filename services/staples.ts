import { supabase } from '../lib/supabase';
import { ItemType, ItemTypeSizeTarget } from '../types';

export async function getHouseholdStaples(householdId: string): Promise<ItemType[]> {
  const { data, error } = await supabase
    .from('item_type')
    .select('*, category(label, item_group_id)')
    .eq('household_id', householdId)
    .order('label');
  if (error) throw error;
  return data ?? [];
}

export async function getSystemStaples(): Promise<ItemType[]> {
  const { data, error } = await supabase
    .from('item_type')
    .select('*, category(label, item_group_id)')
    .is('household_id', null)
    .order('label');
  if (error) throw error;
  return data ?? [];
}

export async function addStapleFromLibrary(
  systemItemTypeId: string,
  householdId: string
): Promise<ItemType> {
  // Fetch the system item type
  const { data: source, error: sError } = await supabase
    .from('item_type')
    .select('*')
    .eq('id', systemItemTypeId)
    .single();
  if (sError) throw sError;

  const { data, error } = await supabase
    .from('item_type')
    .insert({
      household_id: householdId,
      category_id: source.category_id,
      label: source.label,
      default_target_qty: source.default_target_qty,
      per_child: source.per_child,
      thrift_ok: source.thrift_ok,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateStaple(id: string, patch: Partial<ItemType>): Promise<ItemType> {
  const { data, error } = await supabase
    .from('item_type')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteStaple(id: string): Promise<void> {
  const { error } = await supabase.from('item_type').delete().eq('id', id);
  if (error) throw error;
}

export async function getSizeTargets(itemTypeId: string): Promise<ItemTypeSizeTarget[]> {
  const { data, error } = await supabase
    .from('item_type_size_target')
    .select('*')
    .eq('item_type_id', itemTypeId);
  if (error) throw error;
  return data ?? [];
}

export async function upsertSizeTarget(
  itemTypeId: string,
  sizeId: string,
  targetQty: number
): Promise<void> {
  const { error } = await supabase.from('item_type_size_target').upsert(
    { item_type_id: itemTypeId, size_id: sizeId, target_qty: targetQty },
    { onConflict: 'item_type_id,size_id' }
  );
  if (error) throw error;
}

export async function deleteSizeTarget(itemTypeId: string, sizeId: string): Promise<void> {
  const { error } = await supabase
    .from('item_type_size_target')
    .delete()
    .eq('item_type_id', itemTypeId)
    .eq('size_id', sizeId);
  if (error) throw error;
}
