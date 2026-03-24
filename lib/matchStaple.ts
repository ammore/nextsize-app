// Keyword → staple category hints for auto-detect
const STAPLE_KEYWORDS: Record<string, string[]> = {
  outerwear: ['jacket', 'coat', 'snowsuit', 'snow suit', 'puffer', 'rain', 'anorak', 'windbreaker', 'vest', 'parka'],
  layers:    ['fleece', 'zip', 'sherpa', 'hoodie', 'sweatshirt', 'pullover'],
  tops:      ['shirt', 'tee', 'top', 'blouse', 'long sleeve', 'short sleeve', 'onesie', 'bodysuit'],
  bottoms:   ['pants', 'leggings', 'jeans', 'shorts', 'skirt', 'joggers', 'bib'],
  swim:      ['swimsuit', 'swim', 'bathing', 'boardshort', 'rashguard'],
  footwear:  ['shoes', 'boots', 'sandals', 'sneakers', 'slippers', 'crocs', 'clogs', 'kicks'],
};

import { Gender } from '../types';

/**
 * Normalize a raw gender string from Claude (or any untrusted source) to a
 * valid Gender value, or null if unrecognised.
 */
export function normalizeGender(raw: unknown): Gender | null {
  if (raw === 'girls' || raw === 'boys' || raw === 'unisex') return raw;
  return null;
}

export function bestMatchStaple(name: string, itemTypes: { id: string; label: string }[]): string {
  if (!itemTypes.length) return '';
  const lower = name.toLowerCase();

  // Score each staple: keyword hits + word overlap
  let best = itemTypes[0];
  let bestScore = 0;

  for (const staple of itemTypes) {
    let score = 0;
    const stapleWords = staple.label.toLowerCase().split(/\s+/);
    const nameWords = lower.split(/\s+/);

    // Word overlap
    for (const w of nameWords) {
      if (stapleWords.includes(w)) score += 2;
    }

    // Category keyword hints
    for (const [, keywords] of Object.entries(STAPLE_KEYWORDS)) {
      const categoryMatch = itemTypes.find((t) =>
        keywords.some((kw) => t.label.toLowerCase().includes(kw))
      );
      if (categoryMatch?.id === staple.id) {
        if (keywords.some((kw) => lower.includes(kw))) score += 3;
      }
    }

    if (score > bestScore) { bestScore = score; best = staple; }
  }
  return best.id;
}
