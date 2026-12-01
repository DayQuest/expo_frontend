import { LEGALS_API_URL } from '@/constants/api';
import { LEGAL_FALLBACK_CONTENT, type LegalDocId } from '@/constants/legal-fallback';
import type { SupportedLanguage, TranslationKey } from '@/lib/i18n';

export type { LegalDocId };

export const LEGAL_DOCS: Record<
  LegalDocId,
  { titleKey: TranslationKey; webFallback: string }
> = {
  agb: {
    titleKey: 'settings.termsOfService',
    webFallback: 'https://dayquest.de/terms',
  },
  datenschutz: {
    titleKey: 'settings.privacyPolicy',
    webFallback: 'https://dayquest.de/privacy',
  },
  imprint: {
    titleKey: 'settings.imprint',
    webFallback: 'https://dayquest.de/imprint',
  },
};

export function getLegalDocUrl(docId: LegalDocId, lang: SupportedLanguage): string {
  return `${LEGALS_API_URL}/${docId}?lang=${lang}`;
}

export function getLegalOfflineFallback(docId: LegalDocId, lang: SupportedLanguage): string {
  return LEGAL_FALLBACK_CONTENT[docId][lang] ?? LEGAL_FALLBACK_CONTENT[docId].de;
}
