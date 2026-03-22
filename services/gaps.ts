import { supabase } from '../lib/supabase';
import { GapRow } from '../types';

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

  const gaps: GapRow[] = [];

  for (const staple of staples) {
    // Build size window across all matching children
    const sizeWindowIds = new Set<string>();
    const childrenInSize: Record<string, string[]> = {}; // size_id -> child_ids

    for (const child of children) {
      const currentSize = sizes.find((s) => s.id === child.current_clothing_size_id);
      if (!currentSize) continue;

      const window = sizes.filter(
        (s) =>
          s.sort_order >= currentSize.sort_order &&
          s.sort_order <= currentSize.sort_order + child.look_ahead_count
      );
      for (const s of window) {
        sizeWindowIds.add(s.id);
        if (!childrenInSize[s.id]) childrenInSize[s.id] = [];
        childrenInSize[s.id].push(child.id);
      }
    }

    for (const sizeId of sizeWindowIds) {
      const sizeLabel = sizes.find((s) => s.id === sizeId)?.label ?? '';

      // Get target qty (per-size override takes precedence)
      const override = sizeTargets?.find(
        (t) => t.item_type_id === staple.id && t.size_id === sizeId
      );
      let target = override?.target_qty ?? staple.default_target_qty;

      // Multiply by number of children in this size if per_child
      if (staple.per_child) {
        target = target * (childrenInSize[sizeId]?.length ?? 1);
      }

      // Count items owned — use fit_size_id when set, fall back to size_id
      const have = (items ?? []).filter(
        (i) => i.item_type_id === staple.id &&
          (i.fit_size_id ?? i.size_id) === sizeId
      ).length;

      const gap = target - have;
      if (gap > 0) {
        gaps.push({
          item_type_id: staple.id,
          item_type_label: staple.label,
          size_id: sizeId,
          size_label: sizeLabel,
          thrift_ok: staple.thrift_ok,
          per_child: staple.per_child,
          target,
          have,
          gap,
          child_id: childId ?? null,
        });
      }
    }
  }

  // Sort by size sort_order
  gaps.sort((a, b) => {
    const aOrder = sizes.find((s) => s.id === a.size_id)?.sort_order ?? 0;
    const bOrder = sizes.find((s) => s.id === b.size_id)?.sort_order ?? 0;
    return aOrder - bOrder;
  });

  return gaps;
}

export function getShoppingList(gaps: GapRow[]): GapRow[] {
  return gaps.filter((g) => g.thrift_ok);
}
