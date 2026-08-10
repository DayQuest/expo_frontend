// Prod hosts by default; override with EXPO_PUBLIC_* for local gateway
const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

export const API_BASE_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://apiv2.dayquest.de',
);

export const ALGORITHM_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_ALGORITHM_URL ?? 'https://algorithm.dayquest.de',
);

export const CDN_VIDEO_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_CDN_VIDEO_URL ?? 'https://cdn.dayquest.de/video',
);

export const CDN_THUMBNAIL_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_CDN_THUMBNAIL_URL ?? 'https://cdn.dayquest.de/thumbnails',
);

export const CDN_PROFILE_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_CDN_PROFILE_URL ?? 'https://cdn.dayquest.de/profile-pictures',
);

export const CDN_BADGE_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_CDN_BADGE_URL ?? 'https://cdn.dayquest.de/badges',
);

// Gateway paths without legacy /api prefix
export const AUTH_API_URL = `${API_BASE_URL}/auth`;
export const USER_API_URL = `${API_BASE_URL}/users`;
export const QUEST_API_URL = `${API_BASE_URL}/quests`;
export const VIDEO_API_URL = `${API_BASE_URL}/videos`;
export const COMMENT_API_URL = `${API_BASE_URL}/comments`;
export const REPORT_API_URL = `${API_BASE_URL}/reports`;
export const STREAK_API_URL = `${API_BASE_URL}/streaks`;
