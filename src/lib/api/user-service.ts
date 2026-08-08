import { API_BASE_URL, USER_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { AuthService } from '@/lib/auth/auth-service';
import { parseFeedVideo, type FeedVideo } from '@/lib/models/video';

export type UserProfile = {
  uuid?: string;
  username?: string;
  badges?: string[];
  videos?: Record<string, unknown>[];
  profilePicture?: string;
  [key: string]: unknown;
};

export const PROFILE_CDN = 'https://cdn.dayquest.de/profile-pictures';
export const BADGE_CDN = 'https://cdn.dayquest.de/badges';

export function profilePictureUrl(username: string) {
  return `${PROFILE_CDN}/${username}`;
}

export const UserService = {
  async fetchByUuid(uuid: string): Promise<UserProfile | null> {
    if (!uuid) return null;
    return apiRequest<UserProfile>(`${USER_API_URL}/${uuid}`);
  },

  async usernameToUuid(username: string): Promise<string | null> {
    const raw = await apiRequest<string>(`${USER_API_URL}/${encodeURIComponent(username)}/uuid`);
    if (!raw) return null;
    return String(raw).replace(/^"|"$/g, '');
  },

  async fetchByUsername(username: string): Promise<UserProfile | null> {
    return apiRequest<UserProfile>(`${USER_API_URL}/profile/${encodeURIComponent(username)}`);
  },

  async countFollowers(username: string): Promise<number> {
    const raw = await apiRequest<number | string>(
      `${USER_API_URL}/${encodeURIComponent(username)}/followersAsInt`,
    );
    const n = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(n) ? n : 0;
  },

  /** Returns user UUIDs (Flutter listFollowers). */
  async listFollowers(userUuid: string, page = 0, size = 20): Promise<string[]> {
    if (!userUuid) return [];
    const raw = await apiRequest<unknown>(
      `${USER_API_URL}/${userUuid}/followers?page=${page}&size=${size}`,
    );
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => String(item)).filter(Boolean);
  },

  /** Returns user UUIDs (Flutter listFollowing). */
  async listFollowing(userUuid: string, page = 0, size = 20): Promise<string[]> {
    if (!userUuid) return [];
    const raw = await apiRequest<unknown>(
      `${USER_API_URL}/${userUuid}/following?page=${page}&size=${size}`,
    );
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => String(item)).filter(Boolean);
  },

  async isFollowed(userUuid: string): Promise<boolean> {
    const raw = await apiRequest<string | boolean>(`${USER_API_URL}/${userUuid}/isFollowed`);
    return raw === true || raw === 'true';
  },

  async follow(userUuid: string): Promise<boolean> {
    return apiRequestOk(`${USER_API_URL}/${userUuid}/follow`, { method: 'POST' });
  },

  async unfollow(userUuid: string): Promise<boolean> {
    return apiRequestOk(`${USER_API_URL}/${userUuid}/follow`, { method: 'DELETE' });
  },

  async getStreak(userUuid: string): Promise<number> {
    const raw = await apiRequest<number | string>(`${API_BASE_URL}/api/streaks/get`, {
      method: 'POST',
      body: userUuid,
    });
    const n = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(n) ? n : 0;
  },

  async reportUser(userUuid: string, reason: string): Promise<boolean> {
    return apiRequestOk(`${API_BASE_URL}/api/reports/create`, {
      method: 'POST',
      body: {
        description: reason,
        entityId: userUuid,
        type: 'USER',
      },
    });
  },

  videosFromProfile(profile: UserProfile | null): FeedVideo[] {
    if (!profile?.videos || !Array.isArray(profile.videos)) return [];
    return profile.videos.map((item) =>
      parseFeedVideo({
        ...item,
        username: profile.username ?? item.username,
      }),
    );
  },

  async resolveProfile(opts: {
    username?: string | null;
    self?: boolean;
  }): Promise<{ profile: UserProfile; uuid: string } | null> {
    if (opts.self || !opts.username) {
      const uuid = (await AuthService.getUserUUID()) ?? '';
      if (!uuid) return null;
      const profile = await this.fetchByUuid(uuid);
      if (!profile) return null;
      return { profile, uuid };
    }

    const byName = await this.fetchByUsername(opts.username);
    if (byName?.uuid) {
      return { profile: byName, uuid: String(byName.uuid) };
    }

    const uuid = await this.usernameToUuid(opts.username);
    if (!uuid) return null;
    const profile = await this.fetchByUuid(uuid);
    if (!profile) return null;
    return { profile, uuid };
  },
};
