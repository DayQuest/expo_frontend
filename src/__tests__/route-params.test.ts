import { firstParam } from '../lib/route-params';

describe('firstParam', () => {
  it('returns a string value as-is (trimmed)', () => {
    expect(firstParam('hello')).toBe('hello');
    expect(firstParam('  hi  ')).toBe('hi');
  });

  it('returns the first element of an array', () => {
    expect(firstParam(['a', 'b'])).toBe('a');
  });

  it('returns empty string for undefined or null', () => {
    expect(firstParam(undefined)).toBe('');
    expect(firstParam(null)).toBe('');
  });
});
