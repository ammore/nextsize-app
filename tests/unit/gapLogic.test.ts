import { computeGaps, getShoppingList } from '../../lib/gapLogic';
import { GapRow } from '../../types';

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const sizes = [
  { id: 'size-2t', sort_order: 3, label: '2T' },
  { id: 'size-3t', sort_order: 4, label: '3T' },
  { id: 'size-4t', sort_order: 5, label: '4T' },
  { id: 'size-5t', sort_order: 6, label: '5T' },
  { id: 'size-6',  sort_order: 7, label: '6'  },
  { id: 'size-6x', sort_order: 8, label: '6X' },
  { id: 'size-7',  sort_order: 9, label: '7'  },
];

const jacketStaple = {
  id: 'staple-jacket',
  label: 'Jacket',
  default_target_qty: 2,
  per_child: false,
  thrift_ok: true,
};

const teeStaple = {
  id: 'staple-tee',
  label: 'T-Shirt',
  default_target_qty: 3,
  per_child: true,
  thrift_ok: false,
};

const child1 = {
  id: 'child-1',
  current_clothing_size_id: 'size-4t',
  look_ahead_count: 2,
};

const child2 = {
  id: 'child-2',
  current_clothing_size_id: 'size-4t',
  look_ahead_count: 2,
};

// ---------------------------------------------------------------------------
// 1. Basic gap: 1 child, 4T (sort_order=5), look_ahead=2, target=2, 0 items
// ---------------------------------------------------------------------------
describe('basic gap', () => {
  it('returns gap rows for sizes within the look_ahead window', () => {
    const gaps = computeGaps([child1], sizes, [jacketStaple], [], [], undefined);

    // Child is in 4T (sort_order 5) with look_ahead=2 → sizes 5,6,7 = 4T, 5T, 6
    expect(gaps).toHaveLength(3);

    const sizeIds = gaps.map((g) => g.size_id);
    expect(sizeIds).toContain('size-4t');
    expect(sizeIds).toContain('size-5t');
    expect(sizeIds).toContain('size-6');

    for (const g of gaps) {
      expect(g.item_type_id).toBe('staple-jacket');
      expect(g.item_type_label).toBe('Jacket');
      expect(g.target).toBe(2);
      expect(g.have).toBe(0);
      expect(g.gap).toBe(2);
      expect(g.thrift_ok).toBe(true);
      expect(g.per_child).toBe(false);
    }
  });

  it('sets child_id when provided', () => {
    const gaps = computeGaps([child1], sizes, [jacketStaple], [], [], 'child-1');
    expect(gaps.every((g) => g.child_id === 'child-1')).toBe(true);
  });

  it('sets child_id to null when not provided', () => {
    const gaps = computeGaps([child1], sizes, [jacketStaple], [], [], undefined);
    expect(gaps.every((g) => g.child_id === null)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 2. No gap when have >= target
// ---------------------------------------------------------------------------
describe('no gap when fully stocked', () => {
  it('returns no rows for a size that is at or above target', () => {
    // 2 items in each of the 3 window sizes for the jacket
    const items = [
      { item_type_id: 'staple-jacket', size_id: 'size-4t', fit_size_id: null, child_id: null },
      { item_type_id: 'staple-jacket', size_id: 'size-4t', fit_size_id: null, child_id: null },
      { item_type_id: 'staple-jacket', size_id: 'size-5t', fit_size_id: null, child_id: null },
      { item_type_id: 'staple-jacket', size_id: 'size-5t', fit_size_id: null, child_id: null },
      { item_type_id: 'staple-jacket', size_id: 'size-6',  fit_size_id: null, child_id: null },
      { item_type_id: 'staple-jacket', size_id: 'size-6',  fit_size_id: null, child_id: null },
    ];

    const gaps = computeGaps([child1], sizes, [jacketStaple], [], items, undefined);
    expect(gaps).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 3. Partial gap: target=3, have=1 → gap=2
// ---------------------------------------------------------------------------
describe('partial gap', () => {
  it('returns gap = target - have when partially stocked', () => {
    const staple = { ...jacketStaple, default_target_qty: 3 };
    const items = [
      { item_type_id: 'staple-jacket', size_id: 'size-4t', fit_size_id: null, child_id: null },
    ];

    const gaps = computeGaps([child1], sizes, [staple], [], items, undefined);
    const row4t = gaps.find((g) => g.size_id === 'size-4t');

    expect(row4t).toBeDefined();
    expect(row4t!.have).toBe(1);
    expect(row4t!.target).toBe(3);
    expect(row4t!.gap).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// 4. per_child multiplication: 2 children both in 4T, per_child=true, target=2
// ---------------------------------------------------------------------------
describe('per_child multiplication', () => {
  it('multiplies target by number of children in that size window', () => {
    const perChildStaple = {
      id: 'staple-tee',
      label: 'T-Shirt',
      default_target_qty: 2,
      per_child: true,
      thrift_ok: false,
    };

    const gaps = computeGaps([child1, child2], sizes, [perChildStaple], [], [], undefined);

    // Both children are in 4T with look_ahead=2 → sizes 4T, 5T, 6 — all overlap
    // For each overlapping size, both children appear → target = 2 * 2 = 4
    for (const g of gaps) {
      expect(g.target).toBe(4);
      expect(g.gap).toBe(4);
    }
  });
});

// ---------------------------------------------------------------------------
// 5. look_ahead window
// ---------------------------------------------------------------------------
describe('look_ahead window', () => {
  it('includes exactly look_ahead_count + 1 sizes starting from current', () => {
    // look_ahead=3 → sort_orders 5,6,7,8 → 4T, 5T, 6, 6X
    const child = { id: 'child-1', current_clothing_size_id: 'size-4t', look_ahead_count: 3 };
    const gaps = computeGaps([child], sizes, [jacketStaple], [], [], undefined);

    expect(gaps).toHaveLength(4);
    const sizeIds = gaps.map((g) => g.size_id);
    expect(sizeIds).toContain('size-4t');
    expect(sizeIds).toContain('size-5t');
    expect(sizeIds).toContain('size-6');
    expect(sizeIds).toContain('size-6x');
    expect(sizeIds).not.toContain('size-7');
  });

  it('with look_ahead=0 only includes the current size', () => {
    const child = { id: 'child-1', current_clothing_size_id: 'size-4t', look_ahead_count: 0 };
    const gaps = computeGaps([child], sizes, [jacketStaple], [], [], undefined);

    expect(gaps).toHaveLength(1);
    expect(gaps[0].size_id).toBe('size-4t');
  });
});

// ---------------------------------------------------------------------------
// 6. fit_size_id override: item.size_id="3T", item.fit_size_id="4T" → counts toward 4T
// ---------------------------------------------------------------------------
describe('fit_size_id override', () => {
  it('uses fit_size_id instead of size_id when counting inventory', () => {
    // Item is tagged size 3T but fits like 4T
    const items = [
      { item_type_id: 'staple-jacket', size_id: 'size-3t', fit_size_id: 'size-4t', child_id: null },
      { item_type_id: 'staple-jacket', size_id: 'size-3t', fit_size_id: 'size-4t', child_id: null },
    ];

    const gaps = computeGaps([child1], sizes, [jacketStaple], [], items, undefined);
    const row4t = gaps.find((g) => g.size_id === 'size-4t');

    // target=2, have=2 via fit_size_id → no gap for 4T
    expect(row4t).toBeUndefined();

    // 3T itself is not in the window so no row for it either
    const row3t = gaps.find((g) => g.size_id === 'size-3t');
    expect(row3t).toBeUndefined();

    // 5T and 6 should still have gaps
    expect(gaps.find((g) => g.size_id === 'size-5t')).toBeDefined();
    expect(gaps.find((g) => g.size_id === 'size-6')).toBeDefined();
  });

  it('does not count an item toward size_id when fit_size_id is set to a different size', () => {
    // Item size_id=4T but fit_size_id=5T → counts toward 5T, not 4T
    const items = [
      { item_type_id: 'staple-jacket', size_id: 'size-4t', fit_size_id: 'size-5t', child_id: null },
    ];

    const gaps = computeGaps([child1], sizes, [jacketStaple], [], items, undefined);
    const row4t = gaps.find((g) => g.size_id === 'size-4t');
    const row5t = gaps.find((g) => g.size_id === 'size-5t');

    expect(row4t!.have).toBe(0);
    expect(row4t!.gap).toBe(2);
    expect(row5t!.have).toBe(1);
    expect(row5t!.gap).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 7. per-size target override
// ---------------------------------------------------------------------------
describe('per-size target override', () => {
  it('uses sizeTargets target_qty when a matching override exists', () => {
    const sizeTargets = [
      { item_type_id: 'staple-jacket', size_id: 'size-4t', target_qty: 5 },
    ];

    const gaps = computeGaps([child1], sizes, [jacketStaple], sizeTargets, [], undefined);
    const row4t = gaps.find((g) => g.size_id === 'size-4t');

    expect(row4t!.target).toBe(5);
    expect(row4t!.gap).toBe(5);
  });

  it('uses default_target_qty for sizes without an override', () => {
    const sizeTargets = [
      { item_type_id: 'staple-jacket', size_id: 'size-4t', target_qty: 5 },
    ];

    const gaps = computeGaps([child1], sizes, [jacketStaple], sizeTargets, [], undefined);
    const row5t = gaps.find((g) => g.size_id === 'size-5t');

    expect(row5t!.target).toBe(2); // default_target_qty
  });

  it('override does not apply to a different staple', () => {
    const sizeTargets = [
      { item_type_id: 'some-other-staple', size_id: 'size-4t', target_qty: 99 },
    ];

    const gaps = computeGaps([child1], sizes, [jacketStaple], sizeTargets, [], undefined);
    const row4t = gaps.find((g) => g.size_id === 'size-4t');

    expect(row4t!.target).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// 8. Empty children → returns []
// ---------------------------------------------------------------------------
describe('empty children', () => {
  it('returns [] when children array is empty', () => {
    const gaps = computeGaps([], sizes, [jacketStaple], [], [], undefined);
    expect(gaps).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 9. Empty staples → returns []
// ---------------------------------------------------------------------------
describe('empty staples', () => {
  it('returns [] when staples array is empty', () => {
    const gaps = computeGaps([child1], sizes, [], [], [], undefined);
    expect(gaps).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 10. Sorted by size sort_order in output
// ---------------------------------------------------------------------------
describe('sort order', () => {
  it('returns gaps sorted ascending by size sort_order', () => {
    // child in 2T with large look_ahead to get many sizes in output
    const child = { id: 'child-1', current_clothing_size_id: 'size-2t', look_ahead_count: 6 };
    const gaps = computeGaps([child], sizes, [jacketStaple], [], [], undefined);

    const sortOrders = gaps.map((g) => sizes.find((s) => s.id === g.size_id)!.sort_order);
    for (let i = 1; i < sortOrders.length; i++) {
      expect(sortOrders[i]).toBeGreaterThanOrEqual(sortOrders[i - 1]);
    }
  });

  it('interleaved staples are still sorted by size', () => {
    const child = { id: 'child-1', current_clothing_size_id: 'size-4t', look_ahead_count: 2 };
    const stapleA = { id: 'staple-a', label: 'Staple A', default_target_qty: 1, per_child: false, thrift_ok: true };
    const stapleB = { id: 'staple-b', label: 'Staple B', default_target_qty: 1, per_child: false, thrift_ok: true };

    const gaps = computeGaps([child], sizes, [stapleA, stapleB], [], [], undefined);

    const sortOrders = gaps.map((g) => sizes.find((s) => s.id === g.size_id)!.sort_order);
    for (let i = 1; i < sortOrders.length; i++) {
      expect(sortOrders[i]).toBeGreaterThanOrEqual(sortOrders[i - 1]);
    }
  });
});

// ---------------------------------------------------------------------------
// 11. getShoppingList filters to thrift_ok=true only
// ---------------------------------------------------------------------------
describe('getShoppingList', () => {
  it('returns only rows where thrift_ok is true', () => {
    const gaps: GapRow[] = [
      { item_type_id: 'a', item_type_label: 'A', size_id: 's1', size_label: '4T', thrift_ok: true,  per_child: false, target: 2, have: 0, gap: 2, child_id: null },
      { item_type_id: 'b', item_type_label: 'B', size_id: 's2', size_label: '5T', thrift_ok: false, per_child: false, target: 2, have: 0, gap: 2, child_id: null },
      { item_type_id: 'c', item_type_label: 'C', size_id: 's3', size_label: '6',  thrift_ok: true,  per_child: false, target: 1, have: 0, gap: 1, child_id: null },
    ];

    const list = getShoppingList(gaps);
    expect(list).toHaveLength(2);
    expect(list.every((g) => g.thrift_ok)).toBe(true);
    expect(list.map((g) => g.item_type_id)).toEqual(['a', 'c']);
  });

  it('returns [] when no gaps are thrift_ok', () => {
    const gaps: GapRow[] = [
      { item_type_id: 'a', item_type_label: 'A', size_id: 's1', size_label: '4T', thrift_ok: false, per_child: false, target: 2, have: 0, gap: 2, child_id: null },
    ];

    expect(getShoppingList(gaps)).toEqual([]);
  });

  it('returns all rows when all are thrift_ok', () => {
    const gaps: GapRow[] = [
      { item_type_id: 'a', item_type_label: 'A', size_id: 's1', size_label: '4T', thrift_ok: true, per_child: false, target: 2, have: 0, gap: 2, child_id: null },
      { item_type_id: 'b', item_type_label: 'B', size_id: 's2', size_label: '5T', thrift_ok: true, per_child: false, target: 1, have: 0, gap: 1, child_id: null },
    ];

    expect(getShoppingList(gaps)).toHaveLength(2);
  });

  it('returns [] for an empty gaps array', () => {
    expect(getShoppingList([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Additional: child with no current_clothing_size_id is skipped
// ---------------------------------------------------------------------------
describe('child with null size', () => {
  it('skips children with null current_clothing_size_id', () => {
    const childNoSize = { id: 'child-no-size', current_clothing_size_id: null, look_ahead_count: 2 };
    const gaps = computeGaps([childNoSize], sizes, [jacketStaple], [], [], undefined);
    // No valid size window can be built — should return []
    expect(gaps).toEqual([]);
  });

  it('skips the child with no size but still processes children that have a size', () => {
    const childNoSize = { id: 'child-no-size', current_clothing_size_id: null, look_ahead_count: 2 };
    const gaps = computeGaps([childNoSize, child1], sizes, [jacketStaple], [], [], undefined);
    // child1 should still produce gaps
    expect(gaps.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Additional: multiple staples produce independent gap rows
// ---------------------------------------------------------------------------
describe('multiple staples', () => {
  it('computes gaps for each staple independently', () => {
    const stapleA = { id: 'staple-a', label: 'Jacket', default_target_qty: 2, per_child: false, thrift_ok: true };
    const stapleB = { id: 'staple-b', label: 'T-Shirt', default_target_qty: 3, per_child: false, thrift_ok: false };

    const gaps = computeGaps([child1], sizes, [stapleA, stapleB], [], [], undefined);

    const jacketGaps = gaps.filter((g) => g.item_type_id === 'staple-a');
    const teeGaps = gaps.filter((g) => g.item_type_id === 'staple-b');

    expect(jacketGaps.length).toBe(3);
    expect(teeGaps.length).toBe(3);

    expect(jacketGaps.every((g) => g.target === 2)).toBe(true);
    expect(teeGaps.every((g) => g.target === 3)).toBe(true);
  });
});
