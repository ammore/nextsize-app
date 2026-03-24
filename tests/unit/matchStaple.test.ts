import { bestMatchStaple } from '../../lib/matchStaple';

const itemTypes = [
  { id: 'staple-jacket',   label: 'Jacket' },
  { id: 'staple-fleece',   label: 'Fleece' },
  { id: 'staple-tee',      label: 'T-Shirt' },
  { id: 'staple-leggings', label: 'Leggings' },
  { id: 'staple-shorts',   label: 'Shorts' },
  { id: 'staple-swim',     label: 'Swimsuit' },
  { id: 'staple-shoes',    label: 'Shoes' },
];

// ---------------------------------------------------------------------------
// 1. Empty itemTypes → returns ''
// ---------------------------------------------------------------------------
describe('empty itemTypes', () => {
  it('returns empty string when itemTypes is empty', () => {
    expect(bestMatchStaple('jacket', [])).toBe('');
  });

  it('returns empty string for any name when itemTypes is empty', () => {
    expect(bestMatchStaple('', [])).toBe('');
    expect(bestMatchStaple('leggings', [])).toBe('');
  });
});

// ---------------------------------------------------------------------------
// 2. Exact label match → returns that staple's id
// ---------------------------------------------------------------------------
describe('exact label match', () => {
  it('matches a name that exactly equals a staple label (case-insensitive)', () => {
    expect(bestMatchStaple('Jacket', itemTypes)).toBe('staple-jacket');
    expect(bestMatchStaple('jacket', itemTypes)).toBe('staple-jacket');
    expect(bestMatchStaple('JACKET', itemTypes)).toBe('staple-jacket');
  });

  it('matches Fleece exactly', () => {
    expect(bestMatchStaple('Fleece', itemTypes)).toBe('staple-fleece');
  });

  it('matches T-Shirt exactly', () => {
    expect(bestMatchStaple('T-Shirt', itemTypes)).toBe('staple-tee');
  });

  it('matches Leggings exactly', () => {
    expect(bestMatchStaple('Leggings', itemTypes)).toBe('staple-leggings');
  });

  it('matches Shoes exactly', () => {
    expect(bestMatchStaple('Shoes', itemTypes)).toBe('staple-shoes');
  });
});

// ---------------------------------------------------------------------------
// 3. Partial keyword match: "rain jacket" → outerwear/jacket staple
// ---------------------------------------------------------------------------
describe('partial keyword match', () => {
  it('"rain jacket" resolves to the Jacket staple', () => {
    expect(bestMatchStaple('rain jacket', itemTypes)).toBe('staple-jacket');
  });

  it('"winter coat" resolves to the Jacket staple (coat keyword in outerwear)', () => {
    expect(bestMatchStaple('winter coat', itemTypes)).toBe('staple-jacket');
  });

  it('"zip up hoodie" resolves to Fleece staple (hoodie in layers, fleece label matches layers category)', () => {
    // "fleece" label triggers layers category match, "zip" keyword is also in layers
    const result = bestMatchStaple('zip up hoodie', itemTypes);
    expect(result).toBe('staple-fleece');
  });

  it('"kids swimsuit" resolves to Swimsuit staple', () => {
    expect(bestMatchStaple('kids swimsuit', itemTypes)).toBe('staple-swim');
  });

  it('"sneakers" resolves to Shoes staple', () => {
    expect(bestMatchStaple('sneakers', itemTypes)).toBe('staple-shoes');
  });

  it('"rain coat" resolves to Jacket staple', () => {
    expect(bestMatchStaple('rain coat', itemTypes)).toBe('staple-jacket');
  });

  it('"puffer coat" resolves to Jacket staple', () => {
    expect(bestMatchStaple('puffer coat', itemTypes)).toBe('staple-jacket');
  });
});

// ---------------------------------------------------------------------------
// 4. No match → returns first staple's id (fallback)
// ---------------------------------------------------------------------------
describe('no match fallback', () => {
  it('returns the first staple id when no keywords match', () => {
    // "xylophone" has no keyword match and no word overlap
    const result = bestMatchStaple('xylophone', itemTypes);
    expect(result).toBe(itemTypes[0].id);
  });

  it('fallback is always the first element in the provided array', () => {
    const custom = [
      { id: 'first-staple', label: 'Parka' },
      { id: 'second-staple', label: 'Vest' },
    ];
    // "zeppelin" has no match
    expect(bestMatchStaple('zeppelin', custom)).toBe('first-staple');
  });
});

// ---------------------------------------------------------------------------
// 5. "leggings" → bottoms category
// ---------------------------------------------------------------------------
describe('leggings → bottoms', () => {
  it('"leggings" resolves to the Leggings staple', () => {
    expect(bestMatchStaple('leggings', itemTypes)).toBe('staple-leggings');
  });

  it('"yoga leggings" resolves to the Leggings staple', () => {
    expect(bestMatchStaple('yoga leggings', itemTypes)).toBe('staple-leggings');
  });

  it('"joggers" resolves to bottoms (Leggings or Shorts)', () => {
    // "joggers" is a keyword in bottoms — whichever bottoms staple is present
    const bottomsTypes = [
      { id: 'staple-leggings', label: 'Leggings' },
      { id: 'staple-shorts', label: 'Shorts' },
    ];
    const result = bestMatchStaple('joggers', bottomsTypes);
    // Both are in bottoms; leggings label includes "leggings" which is a bottoms keyword
    // The function will pick the one that best satisfies both keyword and word-overlap scoring
    expect(['staple-leggings', 'staple-shorts']).toContain(result);
  });
});

// ---------------------------------------------------------------------------
// 6. "snow suit" → outerwear category
// ---------------------------------------------------------------------------
describe('snow suit → outerwear', () => {
  it('"snow suit" resolves to the Jacket staple (snowsuit/snow suit in outerwear)', () => {
    expect(bestMatchStaple('snow suit', itemTypes)).toBe('staple-jacket');
  });

  it('"snowsuit" resolves to the Jacket staple', () => {
    expect(bestMatchStaple('snowsuit', itemTypes)).toBe('staple-jacket');
  });
});

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------
describe('edge cases', () => {
  it('handles empty name string — returns a staple id (fallback)', () => {
    const result = bestMatchStaple('', itemTypes);
    expect(result).toBe(itemTypes[0].id);
  });

  it('handles a single-item itemTypes array and always returns that id', () => {
    const single = [{ id: 'only-staple', label: 'Socks' }];
    expect(bestMatchStaple('hat', single)).toBe('only-staple');
    expect(bestMatchStaple('jacket', single)).toBe('only-staple');
  });

  it('is case-insensitive for keyword matching', () => {
    expect(bestMatchStaple('JACKET', itemTypes)).toBe('staple-jacket');
    expect(bestMatchStaple('Coat', itemTypes)).toBe('staple-jacket');
  });
});
