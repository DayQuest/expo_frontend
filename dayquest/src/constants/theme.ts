/**
 * DayQuest design tokens from the style cheat.
 * Dark-first visual system: Instrument Sans, tight tracking, pill buttons.
 */

import { Platform } from 'react-native';

/** Letter spacing: -2% of font size */
export function letterSpacing(fontSize: number): number {
  return fontSize * -0.02;
}

export const Palette = {
  base: '#0C0C0C',
  prim: '#111111',
  scnd: '#161616',
  header: '#FFFFFF',
  body: '#616161',
  border: 'rgba(255, 255, 255, 0.18)',
  borderStrong: 'rgba(255, 255, 255, 0.35)',
  primaryButton: '#FFFFFF',
  primaryButtonText: '#0C0C0C',
  success: '#1E4D3A',
  danger: '#5C2525',
  overlay: 'rgba(255, 255, 255, 0.08)',
} as const;

/** App is dark-first per style cheat; both schemes share the same palette for now */
export const Colors = {
  light: {
    text: Palette.header,
    background: Palette.base,
    backgroundElement: Palette.prim,
    backgroundSelected: Palette.scnd,
    textSecondary: Palette.body,
  },
  dark: {
    text: Palette.header,
    background: Palette.base,
    backgroundElement: Palette.prim,
    backgroundSelected: Palette.scnd,
    textSecondary: Palette.body,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light;

export const FontFamily = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semiBold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
} as const;

export const Typography = {
  display: { fontSize: 34, lineHeight: 40, fontFamily: FontFamily.bold },
  bigHeader: { fontSize: 28, lineHeight: 36, fontFamily: FontFamily.bold },
  largeHeader: { fontSize: 24, lineHeight: 28, fontFamily: FontFamily.semiBold },
  mediumHeader: { fontSize: 20, lineHeight: 22, fontFamily: FontFamily.semiBold },
  bigBody: { fontSize: 16, lineHeight: 18, fontFamily: FontFamily.medium },
  normalBody: { fontSize: 14, lineHeight: 16, fontFamily: FontFamily.medium },
  smallBody: { fontSize: 12, lineHeight: 12, fontFamily: FontFamily.medium },
} as const;

export type TypographyVariant = keyof typeof Typography;

export const ButtonSize = {
  large: {
    paddingVertical: 16,
    paddingHorizontal: 24,
    gap: 8,
    fontSize: 16,
    lineHeight: 18,
    iconSize: 22,
  },
  medium: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    gap: 6,
    fontSize: 14,
    lineHeight: 16,
    iconSize: 20,
  },
  small: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 4,
    fontSize: 12,
    lineHeight: 14,
    iconSize: 18,
  },
} as const;

export type ButtonSizeName = keyof typeof ButtonSize;

export const Radius = {
  pill: 999,
  sheet: 28,
  field: 16,
  card: 20,
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: FontFamily.regular,
    serif: 'ui-serif',
    rounded: FontFamily.regular,
    mono: 'ui-monospace',
  },
  default: {
    sans: FontFamily.regular,
    serif: 'serif',
    rounded: FontFamily.regular,
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
