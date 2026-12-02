import { API_BASE_URL } from '@/config/service-config';

export * from '@/config/service-config';

// Gateway paths without legacy /api prefix
export const AUTH_API_URL = `${API_BASE_URL}/auth`;
export const USER_API_URL = `${API_BASE_URL}/users`;
export const QUEST_API_URL = `${API_BASE_URL}/quests`;
export const VIDEO_API_URL = `${API_BASE_URL}/videos`;
export const COMMENT_API_URL = `${API_BASE_URL}/comments`;
export const REPORT_API_URL = `${API_BASE_URL}/reports`;
export const STREAK_API_URL = `${API_BASE_URL}/streaks`;
export const LEGALS_API_URL = `${API_BASE_URL}/legals`;
export const FRIENDS_API_URL = `${API_BASE_URL}/friends`;
export const GROUPS_API_URL = `${API_BASE_URL}/groups`;
export const BADGE_API_URL = `${API_BASE_URL}/badges`;

export function isBetaGateEnabled(raw: string | undefined = process.env.EXPO_PUBLIC_BETA_GATE): boolean {
  return (raw ?? 'true').trim().toLowerCase() !== 'false';
}

export const BETA_GATE_ENABLED = isBetaGateEnabled();
