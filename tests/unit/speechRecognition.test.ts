import { joinResults } from '../../lib/speechRecognition';

describe('joinResults', () => {
  it('returns an empty string for an empty array', () => {
    expect(joinResults([])).toBe('');
  });

  it('joins multiple alternatives with a single space', () => {
    expect(joinResults([
      { transcript: 'rain jacket' },
      { transcript: 'size 4T' },
      { transcript: 'from Poshmark' },
    ])).toBe('rain jacket size 4T from Poshmark');
  });

  it('trims each alternative before joining', () => {
    expect(joinResults([
      { transcript: '  rain jacket  ' },
      { transcript: ' size 4T' },
    ])).toBe('rain jacket size 4T');
  });

  it('skips null or empty transcripts', () => {
    expect(joinResults([
      { transcript: 'first' },
      { transcript: null },
      { transcript: '' },
      { transcript: '   ' },
      { transcript: 'second' },
    ])).toBe('first second');
  });

  it('handles a single alternative', () => {
    expect(joinResults([{ transcript: 'just one item' }])).toBe('just one item');
  });

  it('handles missing transcript field gracefully', () => {
    expect(joinResults([{} as any, { transcript: 'visible' }])).toBe('visible');
  });
});
