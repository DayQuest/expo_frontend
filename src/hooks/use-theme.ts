import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import {
  isThemeMode,
  Palettes,
  type ThemeMode,
  type ThemePalette,
} from '@/constants/theme';
import { storage } from '@/lib/storage';

export const THEME_STORAGE_KEY = 'dq_theme_mode';

export async function loadStoredThemeMode(): Promise<ThemeMode | null> {
  const raw = await storage.getItem(THEME_STORAGE_KEY);
  return isThemeMode(raw) ? raw : null;
}

export async function saveStoredThemeMode(mode: ThemeMode): Promise<void> {
  await storage.setItem(THEME_STORAGE_KEY, mode);
}

export type ThemeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => Promise<void>;
  palette: ThemePalette;
  isDark: boolean;
  // Legacy color aliases for existing components (themed-text / themed-view)
  text: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  textSecondary: string;
};

function buildThemeValue(
  mode: ThemeMode,
  setMode: (mode: ThemeMode) => Promise<void>,
): ThemeContextValue {
  const palette = Palettes[mode] ?? Palettes.dark;
  return {
    mode,
    setMode,
    palette,
    isDark: palette.isDark,
    text: palette.header,
    background: palette.base,
    backgroundElement: palette.prim,
    backgroundSelected: palette.scnd,
    textSecondary: palette.body,
  };
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('dark');

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await loadStoredThemeMode();
      if (active && stored) {
        setModeState(stored);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const palette = Palettes[mode] ?? Palettes.dark;
    if (document.body) {
      document.body.style.backgroundColor = palette.base;
    }
    if (document.documentElement) {
      document.documentElement.style.colorScheme = palette.isDark ? 'dark' : 'light';
    }
  }, [mode]);

  const setMode = useCallback(async (next: ThemeMode) => {
    setModeState(next);
    await saveStoredThemeMode(next);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => buildThemeValue(mode, setMode),
    [mode, setMode],
  );

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (ctx) return ctx;
  return buildThemeValue('dark', saveStoredThemeMode);
}
