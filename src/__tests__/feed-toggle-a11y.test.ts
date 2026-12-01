import { Platform } from 'react-native';

import { toggleA11y } from '../components/video/feed-item';

describe('vote button on/off state for screen readers (UX-014)', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });

  it('uses aria-pressed on web, where accessibilityState.selected is dropped', () => {
    Platform.OS = 'web';
    expect(toggleA11y(true)).toEqual({ 'aria-pressed': true });
    expect(toggleA11y(false)).toEqual({ 'aria-pressed': false });
  });

  it('uses accessibilityState on native', () => {
    Platform.OS = 'ios';
    expect(toggleA11y(true)).toEqual({ accessibilityState: { selected: true } });
  });

  it('adds nothing for plain buttons', () => {
    expect(toggleA11y(undefined)).toEqual({});
  });
});
