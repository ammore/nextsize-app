import { normalizeGender } from '../../lib/matchStaple';
import { FLAGS } from '../../constants/flags';

describe('normalizeGender', () => {
  it('accepts "girls"', () => {
    expect(normalizeGender('girls')).toBe('girls');
  });

  it('accepts "boys"', () => {
    expect(normalizeGender('boys')).toBe('boys');
  });

  it('accepts "unisex"', () => {
    expect(normalizeGender('unisex')).toBe('unisex');
  });

  it('returns null for null', () => {
    expect(normalizeGender(null)).toBeNull();
  });

  it('returns null for undefined', () => {
    expect(normalizeGender(undefined)).toBeNull();
  });

  it('returns null for unknown string', () => {
    expect(normalizeGender('male')).toBeNull();
    expect(normalizeGender('female')).toBeNull();
    expect(normalizeGender('neutral')).toBeNull();
    expect(normalizeGender('')).toBeNull();
  });

  it('returns null for non-string types', () => {
    expect(normalizeGender(1)).toBeNull();
    expect(normalizeGender(true)).toBeNull();
    expect(normalizeGender({})).toBeNull();
  });

  it('is case-sensitive — rejects mixed case', () => {
    // Claude should return lowercase; we don't silently accept variants
    expect(normalizeGender('Girls')).toBeNull();
    expect(normalizeGender('BOYS')).toBeNull();
    expect(normalizeGender('Unisex')).toBeNull();
  });
});

describe('FLAGS.GENDER', () => {
  it('is disabled by default', () => {
    expect(FLAGS.GENDER).toBe(false);
  });
});
