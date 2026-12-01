import { FRIENDS_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { UserService } from '@/lib/api/user-service';
import { logger } from '@/lib/logger';

export type BlockStatus = {
  blocked: boolean;
  blockedBy: boolean;
  hidden: boolean;
};

export type BlockedUser = {
  id: string;
  blockedUuid: string;
  username?: string;
  createdAt?: string;
};

function pageContent(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object' && Array.isArray((raw as { content?: unknown }).content)) {
    return (raw as { content: unknown[] }).content;
  }
  return [];
}

function parseBlocked(raw: unknown): BlockedUser | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const blockedUuid = obj.blockedUuid != null ? String(obj.blockedUuid) : '';
  if (!blockedUuid) return null;
  return {
    id: obj.id != null ? String(obj.id) : blockedUuid,
    blockedUuid,
    createdAt: obj.createdAt != null ? String(obj.createdAt) : undefined,
  };
}

async function enrichWithUsernames(items: BlockedUser[]): Promise<BlockedUser[]> {
  if (items.length === 0) return items;
  const usernameMap = new Map<string, string>();
  await Promise.allSettled(
    items.map(async (item) => {
      const profile = await UserService.fetchByUuid(item.blockedUuid);
      if (profile?.username) {
        usernameMap.set(item.blockedUuid, String(profile.username));
      }
    }),
  );
  return items.map((item) => {
    const username = usernameMap.get(item.blockedUuid);
    return username ? { ...item, username } : item;
  });
}

export const BlockService = {
  async block(userUuid: string): Promise<boolean> {
    if (!userUuid) return false;
    return apiRequestOk(`${FRIENDS_API_URL}/block/${encodeURIComponent(userUuid)}`, {
      method: 'POST',
    });
  },

  async unblock(userUuid: string): Promise<boolean> {
    if (!userUuid) return false;
    const result = await apiRequestOk(`${FRIENDS_API_URL}/block/${encodeURIComponent(userUuid)}`, {
      method: 'DELETE',
    });
    if (!result) {
      logger.warn('blocks', 'Unblock request failed', { userUuid });
    }
    return result;
  },

  async getStatus(userUuid: string): Promise<BlockStatus> {
    if (!userUuid) return { blocked: false, blockedBy: false, hidden: false };
    const raw = await apiRequest<Record<string, unknown>>(
      `${FRIENDS_API_URL}/block/status/${encodeURIComponent(userUuid)}`,
    );
    if (!raw) return { blocked: false, blockedBy: false, hidden: false };
    return {
      blocked: Boolean(raw.blocked),
      blockedBy: Boolean(raw.blockedBy),
      hidden: Boolean(raw.hidden),
    };
  },

  async listBlocked(page = 0, size = 50): Promise<BlockedUser[] | null> {
    const raw = await apiRequest<unknown>(
      `${FRIENDS_API_URL}/blocked?page=${page}&size=${size}`,
    );
    if (raw === null) return null;
    const parsed = pageContent(raw)
      .map(parseBlocked)
      .filter((item): item is BlockedUser => Boolean(item));
    return enrichWithUsernames(parsed);
  },

  /** UUIDs hidden in either direction (blocked + blockedBy). */
  async getHiddenIds(): Promise<Set<string>> {
    const raw = await apiRequest<unknown>(`${FRIENDS_API_URL}/blocked/ids`);
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.map((id) => String(id)));
  },
};
