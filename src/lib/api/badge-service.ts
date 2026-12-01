import { BADGE_API_URL, CDN_BADGE_URL, USER_API_URL } from '@/constants/api';
import { apiRequest } from '@/lib/api/client';

export type BadgeItem = {
  id: string;
  name: string;
  description?: string;
  iconUrl?: string;
};

function parseBadge(raw: unknown): BadgeItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = obj.id != null ? String(obj.id).trim() : '';
  const name = obj.name != null ? String(obj.name).trim() : '';
  if (!id && !name) return null;
  return {
    id: id || name,
    name: name || id,
    description: obj.description != null ? String(obj.description) : undefined,
    iconUrl: obj.iconUrl != null ? String(obj.iconUrl) : undefined,
  };
}

function parseBadgeList(raw: unknown): BadgeItem[] | null {
  if (raw === null) return null;
  if (!Array.isArray(raw)) return [];
  return raw.map(parseBadge).filter((b): b is BadgeItem => Boolean(b));
}

export function badgeAssetUrl(badge: Pick<BadgeItem, 'id' | 'iconUrl'>): string {
  const iconUrl = badge.iconUrl?.trim();
  if (iconUrl && (iconUrl.startsWith('http://') || iconUrl.startsWith('https://'))) {
    return iconUrl;
  }
  return `${CDN_BADGE_URL}/${encodeURIComponent(badge.id)}`;
}

export const BadgeService = {
  async getAllBadges(): Promise<BadgeItem[] | null> {
    const raw = await apiRequest<unknown>(BADGE_API_URL);
    return parseBadgeList(raw);
  },

  async getUserBadges(userUuid: string): Promise<BadgeItem[] | null> {
    if (!userUuid) return [];
    const fromContent = parseBadgeList(
      await apiRequest<unknown>(`${BADGE_API_URL}/user/${encodeURIComponent(userUuid)}`),
    );
    if (fromContent && fromContent.length > 0) return fromContent;

    const fromUser = parseBadgeList(
      await apiRequest<unknown>(`${USER_API_URL}/${encodeURIComponent(userUuid)}/badges`),
    );
    if (fromUser !== null) return fromUser;
    return fromContent;
  },

  async getMyBadges(): Promise<BadgeItem[] | null> {
    const raw = await apiRequest<unknown>(`${BADGE_API_URL}/me`);
    return parseBadgeList(raw);
  },
};
