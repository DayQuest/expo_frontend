import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

type Props = {
  edge: 'top' | 'bottom';
  /** Height in px. */
  size: number;
  /** Black opacity at the screen edge; fades to 0 toward the middle. */
  strength: number;
};

/**
 * A smooth black fade at the top or bottom of a surface (legibility for overlay text).
 * Real CSS gradient, no extra dependency: web takes `backgroundImage` (react-native-web
 * passes it through to CSS), native takes RN's `experimental_backgroundImage`
 * (New Architecture). Eased stops avoid the visible band where a linear fade ends.
 */
export function EdgeFade({ edge, size, strength }: Props) {
  const toward = edge === 'top' ? 'to bottom' : 'to top';
  const a = (k: number) => `rgba(0,0,0,${(strength * k).toFixed(3)})`;
  const gradient = `linear-gradient(${toward}, ${a(1)} 0%, ${a(0.74)} 22%, ${a(0.45)} 45%, ${a(0.2)} 68%, ${a(0.05)} 88%, rgba(0,0,0,0) 100%)`;

  const fill: ViewStyle = (
    Platform.OS === 'web'
      ? { backgroundImage: gradient }
      : { experimental_backgroundImage: gradient }
  ) as ViewStyle;

  return (
    <View
      pointerEvents="none"
      style={[styles.base, edge === 'top' ? { top: 0 } : { bottom: 0 }, { height: size }, fill]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
