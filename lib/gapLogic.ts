import { GapRow } from '../types';

interface GapChild {
  id: string;
  current_clothing_size_id: string | null;
  look_ahead_count: number;
}

interface GapSize {
  id: string;
  sort_order: number;
  label: string;
}

interface GapStaple {
  id: string;
  label: string;
  default_target_qty: number;
  per_child: boolean;
  thrift_ok: boolean;
}

interface GapSizeTarget {
  item_type_id: string;
  size_id: string;
  target_qty: number;
}

interface GapItem {
  item_type_id: string;
  size_id: string;
  fit_size_id: string | null;
  child_id: string | null;
}

export function computeGaps(
  children: GapChild[],
  sizes: GapSize[],
  staples: GapStaple[],
  sizeTargets: GapSizeTarget[],
  items: GapItem[],
  childId?: string,
): GapRow[] {
  if (!children?.length) return [];
  if (!staples?.length) return [];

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
