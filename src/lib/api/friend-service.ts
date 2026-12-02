import { FRIENDS_API_URL, USER_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { UserService } from '@/lib/api/user-service';
import { AuthService } from '@/lib/auth/auth-service';
import { logger } from '@/lib/logger';

export type FriendshipStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'BLOCKED' | 'NONE';

export type FriendshipItem = {
  id: string;
  userUuid: string;
  friendUuid: string;
  otherUserUuid: string;
  otherUsername?: string;
  status: FriendshipStatus;
  createdAt?: string;
};

export type UserSearchResult = {
  uuid?: string;
  username: string;
  profilePicture?: string;
  followers?: number;
};

function pageContent(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object' && Array.isArray((raw as { content?: unknown }).content)) {
    return (raw as { content: unknown[] }).content;
  }
  return [];
}

function parseFriendship(raw: unknown): FriendshipItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = obj.id != null ? String(obj.id) : '';
  const otherUserUuid = obj.otherUserUuid != null ? String(obj.otherUserUuid) : '';
  const userUuid = obj.userUuid != null ? String(obj.userUuid) : '';
  const friendUuid = obj.friendUuid != null ? String(obj.friendUuid) : '';
  const status = (obj.status != null ? String(obj.status).toUpperCase() : 'NONE') as FriendshipStatus;

  if (!id && status === 'NONE') return null;
  return {
    id,
    userUuid,
    friendUuid,
    otherUserUuid: otherUserUuid || friendUuid || userUuid,
    otherUsername: obj.otherUsername != null ? String(obj.otherUsername) : undefined,
    status,
    createdAt: obj.createdAt != null ? String(obj.createdAt) : undefined,
  };
}

export async function enrichFriendshipsWithUsernames(
  items: FriendshipItem[],
): Promise<FriendshipItem[]> {
  const missingUuids = [
    ...new Set(
      items
        .filter((item) => !item.otherUsername && item.otherUserUuid)
        .map((item) => item.otherUserUuid),
    ),
  ];

  if (missingUuids.length === 0) return items;

  const usernameMap = new Map<string, string>();
  const results = await Promise.allSettled(
    missingUuids.map(async (uuid) => {
      const profile = await UserService.fetchByUuid(uuid);
      if (profile?.username) {
        usernameMap.set(uuid, String(profile.username));
      }
    }),
  );

  for (const res of results) {
    if (res.status === 'rejected') {
      logger.debug('friends', 'Failed to resolve username for friend UUID');
    }
  }

  return items.map((item) => {
    if (item.otherUsername || !item.otherUserUuid) return item;
    const resolved = usernameMap.get(item.otherUserUuid);
    return resolved ? { ...item, otherUsername: resolved } : item;
  });
}

export const FriendService = {
  async listFriends(page = 0, size = 20): Promise<FriendshipItem[] | null> {
    const raw = await apiRequest<unknown>(`${FRIENDS_API_URL}?page=${page}&size=${size}`);
    if (raw === null) return null;
    const parsed = pageContent(raw)
      .map(parseFriendship)
      .filter((item): item is FriendshipItem => Boolean(item));
    return enrichFriendshipsWithUsernames(parsed);
  },

  async listPending(page = 0, size = 20): Promise<FriendshipItem[] | null> {
    const raw = await apiRequest<unknown>(`${FRIENDS_API_URL}/pending?page=${page}&size=${size}`);
    if (raw === null) return null;
    const parsed = pageContent(raw)
      .map(parseFriendship)
      .filter((item): item is FriendshipItem => Boolean(item));
    return enrichFriendshipsWithUsernames(parsed);
  },

  async sendRequest(friendUuid: string): Promise<FriendshipItem | null> {
    if (!friendUuid) return null;
    const raw = await apiRequest<unknown>(`${FRIENDS_API_URL}/request/${encodeURIComponent(friendUuid)}`, {
      method: 'POST',
      expectStatus: [200, 201],
    });
    return parseFriendship(raw);
  },

  async acceptRequest(friendshipId: string): Promise<boolean> {
    if (!friendshipId) return false;
    return apiRequestOk(`${FRIENDS_API_URL}/${encodeURIComponent(friendshipId)}/accept`, {
      method: 'POST',
    });
  },

  async declineRequest(friendshipId: string): Promise<boolean> {
    if (!friendshipId) return false;
    return apiRequestOk(`${FRIENDS_API_URL}/${encodeURIComponent(friendshipId)}/decline`, {
      method: 'POST',
    });
  },

  async removeFriend(friendUuid: string): Promise<boolean> {
    if (!friendUuid) return false;
    return apiRequestOk(`${FRIENDS_API_URL}/${encodeURIComponent(friendUuid)}`, {
      method: 'DELETE',
    });
  },

  async getStatus(otherUserUuid: string): Promise<{ status: FriendshipStatus; item: FriendshipItem | null }> {
    if (!otherUserUuid) return { status: 'NONE', item: null };
    const raw = await apiRequest<Record<string, unknown>>(
      `${FRIENDS_API_URL}/status/${encodeURIComponent(otherUserUuid)}`,
    );
    if (!raw) return { status: 'NONE', item: null };
    const status = (raw.status != null ? String(raw.status).toUpperCase() : 'NONE') as FriendshipStatus;
    const item = parseFriendship(raw);
    return { status, item };
  },

  async getCount(): Promise<number> {
    const raw = await apiRequest<{ count?: number }>(`${FRIENDS_API_URL}/count`);
    const n = Number(raw?.count ?? 0);
    return Number.isFinite(n) ? n : 0;
  },

  /**
   * UserController.searchUsers returns 404 when no users match.
   * Treat 404 as an empty result list rather than an error.
   * null = the search itself failed (network/server).
   */
  async searchUsers(query: string, page = 0, size = 15): Promise<UserSearchResult[] | null> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    try {
      const headers = await AuthService.getAuthHeaders();
      const response = await fetch(
        `${USER_API_URL}/search?query=${encodeURIComponent(trimmed)}&page=${page}&size=${size}`,
        { method: 'GET', headers },
      );

      if (response.status === 404) return [];
      if (!response.ok) {
        logger.warn('friends', 'User search failed', { status: response.status });
        return null;
      }

      const data = (await response.json()) as { users?: unknown[] } | unknown[];
      const rows = Array.isArray(data)
        ? data
        : Array.isArray(data?.users)
          ? data.users
          : [];

      const results: UserSearchResult[] = [];
      for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const obj = row as Record<string, unknown>;
        const username = obj.username != null ? String(obj.username).trim() : '';
        if (!username) continue;
        results.push({
          uuid: obj.uuid != null ? String(obj.uuid) : undefined,
          username,
          profilePicture: obj.profilePicture != null ? String(obj.profilePicture) : undefined,
          followers: obj.followers != null ? Number(obj.followers) : undefined,
        });
      }
      return results;
    } catch (err) {
      logger.warn('friends', 'User search network error', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return null;
    }
  },

  async resolveTargetUuid(user: UserSearchResult): Promise<string | null> {
    if (user.uuid) return user.uuid;
    return UserService.usernameToUuid(user.username);
  },
};
