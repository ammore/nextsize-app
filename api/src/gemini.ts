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
