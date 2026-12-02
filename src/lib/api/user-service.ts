import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import {
  CDN_BADGE_URL,
  CDN_PROFILE_URL,
  REPORT_API_URL,
  STREAK_API_URL,
  USER_API_URL,
  VIDEO_API_URL,
} from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { AuthService } from '@/lib/auth/auth-service';
import { tSync } from '@/lib/i18n';
import { logger } from '@/lib/logger';
import { parseFeedVideo, type FeedVideo } from '@/lib/models/video';

export type UserProfile = {
  uuid?: string;
  username?: string;
  badges?: string[];
  videos?: Record<string, unknown>[];
  profilePicture?: string;
  followers?: number;
  following?: boolean;
  [key: string]: unknown;
};

export type FollowUserItem = {
  uuid: string;
  username?: string;
  profilePictureUrl?: string;
};

function parseFollowList(raw: unknown): FollowUserItem[] {
  if (!Array.isArray(raw)) return [];
  const items: FollowUserItem[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const uuid = entry.trim();
      if (uuid) items.push({ uuid });
      continue;
    }
    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const uuid = obj.uuid != null ? String(obj.uuid).trim() : '';
      if (!uuid) continue;
      items.push({
        uuid,
        username: obj.username != null ? String(obj.username) : undefined,
        profilePictureUrl:
          obj.profilePictureUrl != null ? String(obj.profilePictureUrl) : undefined,
      });
    }
  }
  return items;
}

export const PROFILE_CDN = CDN_PROFILE_URL;
export const BADGE_CDN = CDN_BADGE_URL;

const avatarVersions = new Map<string, number>();
const avatarListeners = new Set<() => void>();

export function getAvatarVersion(username: string): number | undefined {
  if (!username) return undefined;
  return avatarVersions.get(username.toLowerCase());
}

export function bumpAvatarVersion(username: string, timestamp = Date.now()): number {
  if (username) {
    avatarVersions.set(username.toLowerCase(), timestamp);
    for (const listener of avatarListeners) {
      listener();
    }
  }
  return timestamp;
}

export function subscribeAvatarVersion(listener: () => void): () => void {
  avatarListeners.add(listener);
  return () => {
    avatarListeners.delete(listener);
  };
}

export function useAvatarVersion(username: string): number | undefined {
  return useSyncExternalStore(
    subscribeAvatarVersion,
    () => getAvatarVersion(username),
    () => getAvatarVersion(username),
  );
}

export function profilePictureUrl(username: string, version?: number | string) {
  const safeName = encodeURIComponent(username || 'default');
  const base = `${USER_API_URL}/profilepicture/${safeName}`;
  const effectiveVersion = version ?? getAvatarVersion(username);
  return effectiveVersion !== undefined ? `${base}?v=${encodeURIComponent(String(effectiveVersion))}` : base;
}

const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_EXTS = ['jpg', 'jpeg', 'png'];
const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png'];

function imageExtension(uri: string, fileName?: string, mimeType?: string): string {
  if (mimeType) {
    const lowerMime = mimeType.toLowerCase();
    if (lowerMime.includes('png')) return 'png';
    if (lowerMime.includes('jpeg') || lowerMime.includes('jpg')) return 'jpg';
  }
  const source = (fileName || uri).split('?')[0];
  const parts = source.split('.');
  return (parts[parts.length - 1] || '').toLowerCase();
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

  // Follower list (gateway returns FollowUserDTO[]; tolerate plain UUID strings)
  /** null = could not be loaded; [] = empty list. */
  async listFollowers(userUuid: string, page = 0, size = 20): Promise<FollowUserItem[] | null> {
    if (!userUuid) return [];
    const raw = await apiRequest<unknown>(
      `${USER_API_URL}/${userUuid}/followers?page=${page}&size=${size}`,
    );
    if (raw === null) return null;
    return parseFollowList(raw);
  },

  // Following list (gateway returns FollowUserDTO[]; tolerate plain UUID strings)
  /** null = could not be loaded; [] = empty list. */
  async listFollowing(userUuid: string, page = 0, size = 20): Promise<FollowUserItem[] | null> {
    if (!userUuid) return [];
    const raw = await apiRequest<unknown>(
      `${USER_API_URL}/${userUuid}/following?page=${page}&size=${size}`,
    );
    if (raw === null) return null;
    return parseFollowList(raw);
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
    const raw = await apiRequest<number | string | { currentStreak?: number; streak?: number }>(
      `${STREAK_API_URL}/user/${userUuid}`,
    );
    if (raw === null || raw === undefined) return 0;
    if (typeof raw === 'object') {
      const n = Number(raw.currentStreak ?? raw.streak ?? 0);
      return Number.isFinite(n) ? n : 0;
    }
    const n = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(n) ? n : 0;
  },

  async reportUser(userUuid: string, reason: string): Promise<boolean> {
    return apiRequestOk(`${REPORT_API_URL}`, {
      method: 'POST',
      body: {
        description: reason,
        entityId: userUuid,
        type: 'USER',
        reason: 'OTHER',
      },
      expectStatus: [200, 201],
    });
  },

  async uploadProfilePicture(input: {
    uri: string;
    file?: Blob;
    fileName?: string;
    mimeType?: string;
    fileSize?: number | null;
  }): Promise<{ ok: boolean; error?: string }> {
    const ext = imageExtension(input.uri, input.fileName, input.mimeType);
    const mimeLower = input.mimeType?.toLowerCase();
    const validExt = ALLOWED_IMAGE_EXTS.includes(ext);
    const validMime = !mimeLower || ALLOWED_IMAGE_MIMES.includes(mimeLower);
    if (!validExt && (!mimeLower || !ALLOWED_IMAGE_MIMES.includes(mimeLower))) {
      return { ok: false, error: tSync('editProfile.invalidFormat') };
    }
    if (!validMime) {
      return { ok: false, error: tSync('editProfile.invalidFormat') };
    }
    if (input.fileSize && input.fileSize > MAX_AVATAR_BYTES) {
      return { ok: false, error: tSync('editProfile.fileTooLarge', { maxMb: 10 }) };
    }

    const effectiveExt = ext === 'png' ? 'png' : 'jpg';
    const contentType = effectiveExt === 'png' ? 'image/png' : 'image/jpeg';
    const uploadName = input.fileName || `avatar.${effectiveExt}`;

    const buildFormData = async (): Promise<FormData | null> => {
      const formData = new FormData();
      if (Platform.OS === 'web') {
        let blob = input.file;
        if (!blob) {
          try {
            const res = await fetch(input.uri);
            if (res.ok) blob = await res.blob();
          } catch {
            return null;
          }
        }
        if (!blob) return null;
        if (blob.size > MAX_AVATAR_BYTES) return null;
        formData.append('file', blob, uploadName);
      } else {
        formData.append('file', {
          uri: input.uri,
          name: uploadName,
          type: contentType,
        } as unknown as Blob);
      }
      return formData;
    };

    try {
      const formData = await buildFormData();
      if (!formData) {
        return { ok: false, error: tSync('editProfile.uploadError') };
      }

      const sendRequest = async () => {
        const token = await AuthService.getUserToken();
        return fetch(`${USER_API_URL}/setprofilepicture`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
      };

      let response = await sendRequest();
      if (response.status === 401) {
        const refreshed = await AuthService.refreshAccessToken();
        if (refreshed) {
          const retryForm = await buildFormData();
          if (retryForm) {
            const token = await AuthService.getUserToken();
            response = await fetch(`${USER_API_URL}/setprofilepicture`, {
              method: 'POST',
              headers: token ? { Authorization: `Bearer ${token}` } : {},
              body: retryForm,
            });
          }
        }
      }

      if (!response.ok) {
        logger.warn('profile', 'Avatar upload failed', { status: response.status });
        return { ok: false, error: tSync('editProfile.uploadError') };
      }

      logger.info('profile', 'Avatar uploaded successfully');
      return { ok: true };
    } catch (err) {
      logger.warn('profile', 'Avatar upload network error', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return { ok: false, error: tSync('editProfile.uploadError') };
    }
  },

  async updateEmail(
    email: string,
    password: string,
  ): Promise<{ ok: boolean; status?: number; error?: string }> {
    try {
      const headers = await AuthService.getAuthHeaders();
      const response = await fetch(`${USER_API_URL}/email`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (response.ok) {
        logger.info('profile', 'Email updated');
        return { ok: true, status: response.status };
      }

      if (response.status === 401) {
        return {
          ok: false,
          status: 401,
          error: tSync('editProfile.emailWrongPassword'),
        };
      }
      if (response.status === 409) {
        return {
          ok: false,
          status: 409,
          error: tSync('editProfile.emailTaken'),
        };
      }

      logger.warn('profile', 'Email update failed', { status: response.status });
      return {
        ok: false,
        status: response.status,
        error: tSync('editProfile.emailUpdateError'),
      };
    } catch (err) {
      logger.warn('profile', 'Email update network error', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return { ok: false, error: tSync('editProfile.emailUpdateError') };
    }
  },

  // user-service profiles carry no videos; video-service owns them. Null on failure.
  async fetchUserVideos(userUuid: string): Promise<FeedVideo[] | null> {
    if (!userUuid) return null;
    const raw = await apiRequest<unknown>(`${VIDEO_API_URL}/user/${encodeURIComponent(userUuid)}`);
    if (!Array.isArray(raw)) return null;
    return raw
      .map((item) => parseFeedVideo((item ?? {}) as Record<string, unknown>))
      .filter((v) => v.uuid && v.uuid !== 'default_video');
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
    guest?: boolean;
  }): Promise<{ profile: UserProfile; uuid: string } | null> {
    if (opts.self || !opts.username) {
      const uuid = (await AuthService.getUserUUID()) ?? '';
      if (!uuid) return null;
      const profile = await this.fetchByUuid(uuid);
      if (!profile) return null;
      return { profile, uuid };
    }

    const byName = await this.fetchByUsername(opts.username);
    if (byName) {
      if (byName.uuid) {
        return { profile: byName, uuid: String(byName.uuid) };
      }
      if (opts.guest) {
        return { profile: byName, uuid: '' };
      }
      const lookedUpUuid = await this.usernameToUuid(opts.username);
      return { profile: byName, uuid: lookedUpUuid ?? '' };
    }

    if (opts.guest) return null;
    const uuid = await this.usernameToUuid(opts.username);
    if (!uuid) return null;
    const profile = await this.fetchByUuid(uuid);
    if (!profile) return null;
    return { profile, uuid };
  },
};
