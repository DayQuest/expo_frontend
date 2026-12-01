import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NativeModules, Platform } from 'react-native';

import de from '@/lib/i18n/de.json';
import en from '@/lib/i18n/en.json';
import { storage } from '@/lib/storage';

export type SupportedLanguage = 'de' | 'en';
export type TranslationKey = keyof typeof en;
export type TranslationParams = Record<string, string | number>;

export const LANGUAGE_STORAGE_KEY = 'dq_language';

export const dictionaries: Record<SupportedLanguage, Record<TranslationKey, string>> = {
  en,
  de,
};

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === 'de' || value === 'en';
}

/** German first: English only when the device clearly asks for it. */
export const DEFAULT_LANGUAGE: SupportedLanguage = 'de';

export function normalizeLocale(locale: string | null | undefined): SupportedLanguage {
  if (!locale) return DEFAULT_LANGUAGE;
  const normalized = locale.trim().toLowerCase();
  if (normalized === 'en' || normalized.startsWith('en-') || normalized.startsWith('en_')) {
    return 'en';
  }
  return DEFAULT_LANGUAGE;
}

export function detectDeviceLanguage(): SupportedLanguage {
  if (typeof navigator !== 'undefined') {
    const navLocale = navigator.languages?.[0] ?? navigator.language;
    if (navLocale) return normalizeLocale(navLocale);
  }

  if (Platform.OS === 'ios') {
    const settings = NativeModules.SettingsManager?.settings as
      | { AppleLocale?: string; AppleLanguages?: string[] }
      | undefined;
    const iosLocale = settings?.AppleLocale ?? settings?.AppleLanguages?.[0];
    if (iosLocale) return normalizeLocale(iosLocale);
  }

  if (Platform.OS === 'android') {
    const i18nManager = NativeModules.I18nManager as { localeIdentifier?: string } | undefined;
    if (i18nManager?.localeIdentifier) {
      return normalizeLocale(i18nManager.localeIdentifier);
    }
  }

  if (typeof Intl !== 'undefined') {
    try {
      const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
      if (intlLocale) return normalizeLocale(intlLocale);
    } catch {
      // Ignore Intl errors in restricted runtimes
    }
  }

  return DEFAULT_LANGUAGE;
}

export function translate(
  language: SupportedLanguage,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const dict = dictionaries[language] ?? dictionaries.en;
  // Singular form: "1 day", not "1 days". A key opts in by adding "<key>_one".
  const singularKey = `${key}_one` as TranslationKey;
  const useSingular = Number(params?.count) === 1 && singularKey in dictionaries.en;
  const lookupKey = useSingular ? singularKey : key;
  let template = dict[lookupKey] ?? dictionaries.en[lookupKey] ?? String(lookupKey);
  if (!params) return template;

  for (const [paramKey, paramValue] of Object.entries(params)) {
    template = template.replaceAll(`{${paramKey}}`, String(paramValue));
  }
  return template;
}

let activeLanguage: SupportedLanguage = detectDeviceLanguage();

export function getActiveLanguage(): SupportedLanguage {
  return activeLanguage;
}

export function setActiveLanguageSync(language: SupportedLanguage): void {
  activeLanguage = language;
}

export function tSync(key: TranslationKey, params?: TranslationParams): string {
  return translate(activeLanguage, key, params);
}

export async function loadStoredLanguage(): Promise<SupportedLanguage | null> {
  const raw = await storage.getItem(LANGUAGE_STORAGE_KEY);
  return isSupportedLanguage(raw) ? raw : null;
}

export async function saveStoredLanguage(language: SupportedLanguage): Promise<void> {
  activeLanguage = language;
  await storage.setItem(LANGUAGE_STORAGE_KEY, language);
}

type I18nContextValue = {
  language: SupportedLanguage;
  setLanguage: (language: SupportedLanguage) => Promise<void>;
  t: (key: TranslationKey, params?: TranslationParams) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    const detected = detectDeviceLanguage();
    activeLanguage = detected;
    return detected;
  });

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await loadStoredLanguage();
      if (!active || !stored) return;
      activeLanguage = stored;
      setLanguageState(stored);
    })();
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (next: SupportedLanguage) => {
    activeLanguage = next;
    setLanguageState(next);
    await saveStoredLanguage(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(language, key, params),
    [language],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t],
  );

  return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  return {
    language: activeLanguage,
    setLanguage: saveStoredLanguage,
    t: (key, params) => translate(activeLanguage, key, params),
  };
}
