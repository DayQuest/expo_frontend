import { API_BASE_URL } from '@/constants/api';

export type LegalDocId = 'agb' | 'datenschutz';

export const LEGAL_DOCS: Record<
  LegalDocId,
  { title: string; apiPath: string; webFallback: string }
> = {
  agb: {
    title: 'Terms of Service',
    apiPath: `${API_BASE_URL}/api/legals/agb`,
    webFallback: 'https://dayquest.de/terms',
  },
  datenschutz: {
    title: 'Privacy Policy',
    apiPath: `${API_BASE_URL}/api/legals/datenschutz`,
    webFallback: 'https://dayquest.de/privacy',
  },
};
