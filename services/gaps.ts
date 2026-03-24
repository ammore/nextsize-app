import { supabase } from '../lib/supabase';
import { GapRow } from '../types';
import { computeGaps } from '../lib/gapLogic';

export async function getGaps(
  householdId: string,
  childId?: string
): Promise<GapRow[]> {
  // Fetch children (optionally filtered)
  const childQuery = supabase
    .from('child')
    .select('id, current_clothing_size_id, look_ahead_count, household_id')
    .eq('household_id', householdId);
  const { data: children, error: cErr } = childId
    ? await childQuery.eq('id', childId)
    : await childQuery;
  if (cErr) throw cErr;
  if (!children?.length) return [];

  // Fetch all sizes (clothing) ordered by sort_order
  const { data: sizes, error: sErr } = await supabase
    .from('size')
    .select('id, sort_order, label')
    .eq('item_group_id', '00000000-0000-0000-0000-000000000001')
    .order('sort_order');
  if (sErr) throw sErr;

  // Fetch household staples
  const { data: staples, error: stErr } = await supabase
    .from('item_type')
    .select('id, label, default_target_qty, per_child, thrift_ok')
    .eq('household_id', householdId);
  if (stErr) throw stErr;
  if (!staples?.length) return [];

  // Fetch per-size target overrides
  const { data: sizeTargets, error: tErr } = await supabase
    .from('item_type_size_target')
    .select('item_type_id, size_id, target_qty')
    .in('item_type_id', staples.map((s) => s.id));
  if (tErr) throw tErr;

  // Fetch all items for this household
  const { data: items, error: iErr } = await supabase
    .from('item')
    .select('item_type_id, size_id, fit_size_id, child_id')
    .eq('household_id', householdId);
  if (iErr) throw iErr;

  return computeGaps(children, sizes ?? [], staples, sizeTargets ?? [], items ?? [], childId);
}

export { getShoppingList } from '../lib/gapLogic';
