import { validateMessage, MAX_MESSAGE_LENGTH } from '../../lib/feedbackValidation';

describe('validateMessage', () => {
  it('accepts a normal message', () => {
    expect(validateMessage('App crashed when I tapped voice')).toEqual({ ok: true });
  });

  it('trims before checking length', () => {
    expect(validateMessage('   hi   ')).toEqual({ ok: true });
  });

  it('rejects an empty string', () => {
    const result = validateMessage('');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/describe/i);
  });

  it('rejects whitespace-only input', () => {
    const result = validateMessage('   \n\t  ');
    expect(result.ok).toBe(false);
  });

  it('rejects messages over the max length', () => {
    const tooLong = 'a'.repeat(MAX_MESSAGE_LENGTH + 1);
    const result = validateMessage(tooLong);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/too long/i);
  });

  it('accepts a message exactly at the max length', () => {
    const atMax = 'a'.repeat(MAX_MESSAGE_LENGTH);
    expect(validateMessage(atMax)).toEqual({ ok: true });
  });
});
