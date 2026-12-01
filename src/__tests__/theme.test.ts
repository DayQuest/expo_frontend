import { isThemeMode, letterSpacing, Palettes } from '../constants/theme';
import { loadStoredThemeMode, saveStoredThemeMode, THEME_STORAGE_KEY } from '../hooks/use-theme';
import { storage } from '../lib/storage';

describe('letterSpacing', () => {
  it('returns -2% of the font size', () => {
    expect(letterSpacing(100)).toBeCloseTo(-2);
    expect(letterSpacing(16)).toBeCloseTo(-0.32);
  });
});

describe('theme palettes and persistence', () => {
  afterEach(async () => {
    await storage.removeItem(THEME_STORAGE_KEY);
  });

  it('defines distinct Light, Dark, and pure-black OLED palettes', () => {
    expect(Palettes.oled.base).toBe('#000000');
    expect(Palettes.dark.isDark).toBe(true);
    expect(Palettes.oled.isDark).toBe(true);
    expect(Palettes.light.isDark).toBe(false);
    expect(Palettes.light.base).toBe('#FFFFFF');
    expect(Palettes.light.header).not.toBe(Palettes.dark.header);
    expect(Palettes.light.base).not.toBe(Palettes.dark.base);
  });

  it('validates ThemeMode values', () => {
    expect(isThemeMode('light')).toBe(true);
    expect(isThemeMode('dark')).toBe(true);
    expect(isThemeMode('oled')).toBe(true);
    expect(isThemeMode('sepia')).toBe(false);
    expect(isThemeMode(null)).toBe(false);
  });

  it('persists and restores theme mode from storage', async () => {
    expect(await loadStoredThemeMode()).toBeNull();
    await saveStoredThemeMode('oled');
    expect(await loadStoredThemeMode()).toBe('oled');
    await saveStoredThemeMode('light');
    expect(await loadStoredThemeMode()).toBe('light');
  });
});
