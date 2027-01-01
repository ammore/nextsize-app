import { GoogleGenAI } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

export async function parseVoiceTranscript(transcript: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set.');
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
    contents: `You are helping a parent log their kids' clothing inventory. Parse the following spoken transcript into a list of clothing items.

For each item extract:
- name: item type (e.g. "Snow Suit", "Rain Jacket", "Leggings")
- brand: brand name if mentioned, otherwise null
- size: clothing size if mentioned (e.g. "4T", "6-12m", "size 8"), otherwise null
- source: where it came from if mentioned — one of: "Bought New", "Thrifted", "Poshmark", "eBay", "FB Marketplace", "Hand-me-down", "Gift", or null
- condition: one of "new", "like_new", "good", "fair", "poor" — infer from context if possible, default to "good"
- description: any additional details mentioned (color, pattern, style) as a short phrase, or null if none
- gender: infer from context if possible — one of "girls", "boys", "unisex", or null if unclear

Return ONLY valid JSON in this exact format, no explanation:
{"items": [{"name": "...", "brand": null, "size": null, "source": null, "condition": "good", "description": null, "gender": null}]}

Transcript: "${transcript}"`,
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: 1500,
    },
  });

  const rawText = (response.text ?? '').replace(/```json|```/g, '').trim();
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Could not parse AI response');
  return JSON.parse(jsonMatch[0]);
}

export interface CandidateItemForMatch {
  id: string;
  itemType: string;
  brand: string;
  size: string;
  condition: string;
  gender: string | null;
  notes: string | null;
}

export interface PhotoInputForMatch {
  id: string;
  base64: string;
  mimeType?: string;
}

export interface PhotoMatchResult {
  photoId: string;
  itemId: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

export async function matchPhotosToItems(
  photos: PhotoInputForMatch[],
  items: CandidateItemForMatch[]
): Promise<PhotoMatchResult[]> {
  if (photos.length === 0) return [];
  if (items.length === 0) {
    return photos.map((p) => ({
      photoId: p.id,
      itemId: null,
      confidence: 'low',
      reason: 'No inventory items available to match',
    }));
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set.');
  }

  const itemSummary = items
    .map(
      (item, idx) =>
        `${idx + 1}. id="${item.id}" | type="${item.itemType}" | size="${item.size}" | brand="${item.brand}" | condition="${item.condition}"${
          item.gender ? ` | gender="${item.gender}"` : ''
        }${item.notes ? ` | notes="${item.notes}"` : ''}`
    )
    .join('\n');

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: `You are helping a parent match clothing photos to items they logged in their kids' wardrobe inventory.

Candidate inventory items:
${itemSummary}

Rules:
1. For each photo below, pick the single best matching item "id" from the candidate list above, or null if no candidate matches the garment in the photo.
2. Each candidate item id may be matched to AT MOST ONE photo (1-to-1 matching). Do not reuse an itemId across multiple photos.
3. Match based on garment type (e.g. jacket, leggings, boots, pajamas), visible brand/logo, color/pattern mentioned in notes, and overall style.
4. If multiple items share nearly identical metadata (e.g. two pairs of jeans in the same size), assign each matching photo to a distinct item and set confidence to "medium" with a reason reminding the user to verify.
5. Set confidence to:
   - "high": clear visual match to garment type + brand/color/notes
   - "medium": plausible match (e.g. right garment type, or duplicate entries)
   - "low": weak guess or no match (use itemId: null when nothing fits)

Return ONLY valid JSON in this exact format:
{"matches": [{"photoId": "...", "itemId": "..." | null, "confidence": "high" | "medium" | "low", "reason": "short 5-12 word reason"}]}`,
    },
  ];

  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    parts.push({ text: `Photo ${i + 1} (photoId="${p.id}"):` });
    parts.push({
      inlineData: {
        mimeType: p.mimeType || 'image/jpeg',
        data: p.base64,
      },
    });
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
    contents: [{ role: 'user', parts }],
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    },
  });

  const rawText = (response.text ?? '').replace(/```json|```/g, '').trim();
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Could not parse AI photo match response');

  const parsed = JSON.parse(jsonMatch[0]) as { matches?: Array<Partial<PhotoMatchResult>> };
  const validItemIds = new Set(items.map((i) => i.id));
  const rawByPhotoId = new Map<string, Partial<PhotoMatchResult>>();
  for (const m of parsed.matches ?? []) {
    if (m.photoId) rawByPhotoId.set(m.photoId, m);
  }

  const confidenceRank: Record<'high' | 'medium' | 'low', number> = {
    high: 3,
    medium: 2,
    low: 1,
  };

  // Normalize results in original photo order
  const normalized: PhotoMatchResult[] = photos.map((p) => {
    const raw = rawByPhotoId.get(p.id);
    const candidateId = raw?.itemId && validItemIds.has(raw.itemId) ? raw.itemId : null;
    const confidence: 'high' | 'medium' | 'low' =
      raw?.confidence === 'high' || raw?.confidence === 'medium' || raw?.confidence === 'low'
        ? raw.confidence
        : candidateId
          ? 'medium'
          : 'low';
    return {
      photoId: p.id,
      itemId: candidateId,
      confidence: candidateId ? confidence : 'low',
      reason:
        typeof raw?.reason === 'string' && raw.reason.trim()
          ? raw.reason.trim()
          : candidateId
            ? 'Visual match'
            : 'No matching item found',
    };
  });

  // Enforce 1-to-1 itemId uniqueness, keeping the highest-confidence assignment
  const orderByConfidence = [...normalized.keys()].sort(
    (a, b) => confidenceRank[normalized[b].confidence] - confidenceRank[normalized[a].confidence]
  );
  const claimedItemIds = new Set<string>();
  for (const idx of orderByConfidence) {
    const match = normalized[idx];
    if (!match.itemId) continue;
    if (claimedItemIds.has(match.itemId)) {
      normalized[idx] = {
        ...match,
        itemId: null,
        confidence: 'low',
        reason: 'Another photo matched this item better — pick manually',
      };
    } else {
      claimedItemIds.add(match.itemId);
    }
  }

  return normalized;
}
