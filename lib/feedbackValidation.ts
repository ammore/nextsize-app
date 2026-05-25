export const MAX_MESSAGE_LENGTH = 5000;

export type ValidationResult = { ok: true } | { ok: false; error: string };

export function validateMessage(message: string): ValidationResult {
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: 'Please describe what happened.' };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, error: `Message is too long (max ${MAX_MESSAGE_LENGTH} characters).` };
  }
  return { ok: true };
}
