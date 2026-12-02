/**
 * DayQuest design tokens from the style cheat + Flutter Light/Dark/OLED parity.
 */

/** Letter spacing: -2% of font size */
export function letterSpacing(fontSize: number): number {
  return fontSize * -0.02;
}

export type ThemeMode = 'light' | 'dark' | 'oled';

/** Storage key for the chosen theme; also read by the pre-paint script in +html.tsx. */
export const THEME_STORAGE_KEY = 'dq_theme_mode';

export type ThemePalette = {
  base: string;
  prim: string;
  scnd: string;
  header: string;
  body: string;
  border: string;
  borderStrong: string;
  primaryButton: string;
  primaryButtonText: string;
  success: string;
  successText: string;
  danger: string;
  dangerText: string;
  onSemanticButton: string;
  /** Warm brand accent for streak, progress and the create button. Use sparingly. */
  accent: string;
  /** Text/icon color on top of `accent`. */
  onAccent: string;
  overlay: string;
  backdrop: string;
  /** Page color around the 460px web column on wide screens. */
  shell: string;
  statusBar: 'light' | 'dark';
  isDark: boolean;
};

export const Palettes: Record<ThemeMode, ThemePalette> = {
  dark: {
    base: '#0C0C0C',
    prim: '#141218',
    scnd: '#1B1A21',
    header: '#FFFFFF',
    body: '#938F99',
    border: 'rgba(255, 255, 255, 0.18)',
    borderStrong: 'rgba(255, 255, 255, 0.35)',
    primaryButton: '#FFFFFF',
    primaryButtonText: '#0C0C0C',
    success: '#1E4D3A',
    successText: '#81C784',
    danger: '#5C2525',
    dangerText: '#E57373',
    onSemanticButton: '#FFFFFF',
    accent: '#FF8A3D',
    onAccent: '#1A0E05',
    overlay: 'rgba(255, 255, 255, 0.08)',
    backdrop: 'rgba(0, 0, 0, 0.65)',
    shell: '#050505',
    statusBar: 'light',
    isDark: true,
  },
  oled: {
    base: '#000000',
    prim: '#0B0A0F',
    scnd: '#141218',
    header: '#FFFFFF',
    body: '#938F99',
    border: 'rgba(255, 255, 255, 0.16)',
    borderStrong: 'rgba(255, 255, 255, 0.32)',
    primaryButton: '#FFFFFF',
    primaryButtonText: '#000000',
    success: '#1B5E20',
    successText: '#81C784',
    danger: '#6E1E1E',
    dangerText: '#EF9A9A',
    onSemanticButton: '#FFFFFF',
    accent: '#FF8A3D',
    onAccent: '#000000',
    overlay: 'rgba(255, 255, 255, 0.06)',
    backdrop: 'rgba(0, 0, 0, 0.78)',
    shell: '#000000',
    statusBar: 'light',
    isDark: true,
  },
  light: {
    base: '#FFFFFF',
    prim: '#F5F5F7',
    scnd: '#EAEAEF',
    header: '#141218',
    body: '#5A5863',
    border: 'rgba(20, 18, 24, 0.14)',
    borderStrong: 'rgba(20, 18, 24, 0.32)',
    primaryButton: '#141218',
    primaryButtonText: '#FFFFFF',
    success: '#2E7D32',
    successText: '#1B5E20',
    danger: '#C62828',
    dangerText: '#B71C1C',
    onSemanticButton: '#FFFFFF',
    // Darker than the dark-mode orange so white text on it passes 4.5:1.
    accent: '#C2410C',
    onAccent: '#FFFFFF',
    overlay: 'rgba(20, 18, 24, 0.06)',
    backdrop: 'rgba(0, 0, 0, 0.45)',
    shell: '#E5E7EB',
    statusBar: 'dark',
    isDark: false,
  },
};

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'oled';
}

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
  mediumHeader: { fontSize: 20, lineHeight: 26, fontFamily: FontFamily.semiBold },
  // Body sizes use ~1.35x line height so wrapped copy never collides
  // (the old 1.0-1.15x values clipped descenders and cramped multi-line text).
  bigBody: { fontSize: 16, lineHeight: 22, fontFamily: FontFamily.medium },
  normalBody: { fontSize: 14, lineHeight: 20, fontFamily: FontFamily.medium },
  smallBody: { fontSize: 12, lineHeight: 16, fontFamily: FontFamily.medium },
  tabLabel: { fontSize: 11, lineHeight: 14, fontFamily: FontFamily.semiBold },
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

/**
 * Corners: pair every non-pill radius with `borderCurve: 'continuous'` (G2,
 * curvature-continuous "squircle" corners like iOS). Card, Sheet, ListRow,
 * TextField and the error box already do. iOS only; Android and web draw
 * plain G1 arcs and ignore the prop.
 */
export const Radius = {
  pill: 999,
  sheet: 28,
  field: 16,
  card: 20,
  /** Checkboxes and other tiny square controls. */
  small: 6,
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

export const IconSize = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
} as const;

/** Minimum touch target (Apple HIG 44pt). */
export const MinTouch = 44;

/** Extra hit area for small inline controls (text links, chips, icons). */
export const HitSlop = { top: 10, bottom: 10, left: 10, right: 10 } as const;

/**
 * Colors drawn over video. Video surfaces stay dark whatever the app theme,
 * so these are fixed instead of living in ThemePalette.
 */
export const VideoOverlay = {
  background: '#000000',
  scrim: 'rgba(0, 0, 0, 0.55)',
  scrimSoft: 'rgba(0, 0, 0, 0.18)',
  text: '#FFFFFF',
  textMuted: 'rgba(255, 255, 255, 0.75)',
} as const;
