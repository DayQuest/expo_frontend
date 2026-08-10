export type LegalDocId = 'agb' | 'datenschutz';

// Public site only — gateway has no /legals routes
export const LEGAL_DOCS: Record<
  LegalDocId,
  { title: string; apiPath: string; webFallback: string }
> = {
  agb: {
    title: 'Terms of Service',
    apiPath: 'https://dayquest.de/terms',
    webFallback: 'https://dayquest.de/terms',
  },
  datenschutz: {
    title: 'Privacy Policy',
    apiPath: 'https://dayquest.de/privacy',
    webFallback: 'https://dayquest.de/privacy',
  },
};
