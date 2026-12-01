import {
  dictionaries,
  LANGUAGE_STORAGE_KEY,
  loadStoredLanguage,
  normalizeLocale,
  saveStoredLanguage,
  translate,
  type TranslationKey,
} from '../lib/i18n';
import de from '../lib/i18n/de.json';
import en from '../lib/i18n/en.json';
import { storage } from '../lib/storage';

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe('i18n dictionaries', () => {
  it('has identical keys in en.json and de.json', () => {
    const enKeys = Object.keys(en).sort();
    const deKeys = Object.keys(de).sort();
    expect(deKeys).toEqual(enKeys);
  });

  it('has non-empty translations and matching placeholders for every key', () => {
    const keys = Object.keys(en) as TranslationKey[];
    for (const key of keys) {
      const enVal = dictionaries.en[key];
      const deVal = dictionaries.de[key];
      expect(typeof enVal).toBe('string');
      expect(typeof deVal).toBe('string');
      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(deVal.trim().length).toBeGreaterThan(0);
      expect(extractPlaceholders(deVal)).toEqual(extractPlaceholders(enVal));
    }
  });
});

describe('i18n translation and locale detection', () => {
  afterEach(async () => {
    await storage.removeItem(LANGUAGE_STORAGE_KEY);
  });

  it('translates keys and interpolates parameters in EN and DE', () => {
    expect(translate('en', 'settings.title')).toBe('Settings');
    expect(translate('de', 'settings.title')).toBe('Einstellungen');
    expect(translate('en', 'quest.rerollLabel', { count: 2 })).toBe('Reroll  2/3');
    expect(translate('de', 'profile.streakDays', { count: 5 })).toBe('Streak 5 Tage');
  });

  it('normalizes browser/device locales to de or en', () => {
    expect(normalizeLocale('de')).toBe('de');
    expect(normalizeLocale('de-DE')).toBe('de');
    expect(normalizeLocale('de_AT')).toBe('de');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('fr-FR')).toBe('de');
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('en_GB')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('de');
  });

  it('persists and loads stored language preference', async () => {
    expect(await loadStoredLanguage()).toBeNull();
    await saveStoredLanguage('de');
    expect(await loadStoredLanguage()).toBe('de');
    await saveStoredLanguage('en');
    expect(await loadStoredLanguage()).toBe('en');
  });
});

describe('plural forms', () => {
  it('uses the _one form for a count of 1 and the plain form otherwise (UX-015)', () => {
    const { translate } = require('../lib/i18n');
    expect(translate('en', 'streak.daysCount', { count: 1 })).toBe('1 day');
    expect(translate('en', 'streak.daysCount', { count: 3 })).toBe('3 days');
    expect(translate('de', 'profile.streakButton', { count: 1 })).toBe('Streak · 1 Tag');
    expect(translate('de', 'profile.streakButton', { count: 0 })).toBe('Streak · 0 Tage');
  });
});
