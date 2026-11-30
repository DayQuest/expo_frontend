import { letterSpacing } from '../constants/theme';

describe('letterSpacing', () => {
  it('returns -2% of the font size', () => {
    expect(letterSpacing(100)).toBeCloseTo(-2);
    expect(letterSpacing(16)).toBeCloseTo(-0.32);
  });
});
