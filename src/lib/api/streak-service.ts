import { STREAK_API_URL } from '@/constants/api';
import { apiRequest } from '@/lib/api/client';
import { UserService } from '@/lib/api/user-service';
import type { TranslationKey } from '@/lib/i18n';

export type StreakInfo = {
  id?: string;
  userUuid?: string;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate?: string | null;
  username?: string;
};

function pageContent(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object' && Array.isArray((raw as { content?: unknown }).content)) {
    return (raw as { content: unknown[] }).content;
  }
  return [];
}

function parseStreak(raw: unknown): StreakInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const current = Number(obj.currentStreak ?? obj.streak ?? 0);
  const longest = Number(obj.longestStreak ?? current);
  return {
    id: obj.id != null ? String(obj.id) : undefined,
    userUuid: obj.userUuid != null ? String(obj.userUuid) : undefined,
    currentStreak: Number.isFinite(current) ? current : 0,
    longestStreak: Number.isFinite(longest) ? longest : 0,
    lastActivityDate: obj.lastActivityDate != null ? String(obj.lastActivityDate) : null,
    username: obj.username != null ? String(obj.username) : undefined,
  };
}

export function getStreakTier(count: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0;
  if (count <= 3) return 1;
  if (count <= 7) return 2;
  return 3;
}

export function getStreakMotivationKey(count: number, variant = 0): TranslationKey {
  const pickSecond = variant % 2 === 1;
  if (count <= 0) {
    return pickSecond ? 'streak.motivation0b' : 'streak.motivation0a';
  }
  if (count < 6) {
    return pickSecond ? 'streak.motivation1b' : 'streak.motivation1a';
  }
  return pickSecond ? 'streak.motivation2b' : 'streak.motivation2a';
}

async function enrichUsernames(items: StreakInfo[]): Promise<StreakInfo[]> {
  const missingUuids = [
    ...new Set(items.filter((i) => !i.username && i.userUuid).map((i) => i.userUuid!)),
  ];
  if (missingUuids.length === 0) return items;

  const map = new Map<string, string>();
  await Promise.allSettled(
    missingUuids.map(async (uuid) => {
      const profile = await UserService.fetchByUuid(uuid);
      if (profile?.username) map.set(uuid, String(profile.username));
    }),
  );

  return items.map((item) => {
    if (item.username || !item.userUuid) return item;
    const found = map.get(item.userUuid);
    return found ? { ...item, username: found } : item;
  });
}

export const StreakService = {
  /** Count today toward the caller's streak; the backend ignores repeat calls on the same day. */
  async recordActivity(): Promise<StreakInfo | null> {
    const raw = await apiRequest<unknown>(`${STREAK_API_URL}/record`, { method: 'POST' });
    return parseStreak(raw);
  },

  async getMyStreak(): Promise<StreakInfo | null> {
    const raw = await apiRequest<unknown>(STREAK_API_URL);
    return parseStreak(raw);
  },

  async getUserStreak(userUuid: string): Promise<StreakInfo | null> {
    if (!userUuid) return null;
    const raw = await apiRequest<unknown>(`${STREAK_API_URL}/user/${encodeURIComponent(userUuid)}`);
    return parseStreak(raw);
  },

  async getLeaderboard(page = 0, size = 20): Promise<StreakInfo[] | null> {
    const raw = await apiRequest<unknown>(
      `${STREAK_API_URL}/leaderboard?page=${page}&size=${size}`,
    );
    if (raw === null) return null;
    const items = pageContent(raw)
      .map(parseStreak)
      .filter((s): s is StreakInfo => Boolean(s));
    return enrichUsernames(items);
  },

  async getLongestLeaderboard(page = 0, size = 20): Promise<StreakInfo[] | null> {
    const raw = await apiRequest<unknown>(
      `${STREAK_API_URL}/leaderboard/longest?page=${page}&size=${size}`,
    );
    if (raw === null) return null;
    const items = pageContent(raw)
      .map(parseStreak)
      .filter((s): s is StreakInfo => Boolean(s));
    return enrichUsernames(items);
  },
};
