import { QUEST_API_URL, REPORT_API_URL, USER_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';

export type UserInfo = {
  username?: string;
  uuid?: string;
  [key: string]: unknown;
};

export type QuestInfo = {
  uuid?: string;
  title?: string;
  description?: string;
  likes?: number;
  dislikes?: number;
  liked?: boolean;
  disliked?: boolean;
  [key: string]: unknown;
};

export const QuestService = {
  async fetchUserData(uuid: string): Promise<UserInfo | null> {
    if (!uuid) return null;
    return apiRequest<UserInfo>(`${USER_API_URL}/${uuid}`);
  },

  // Assigned daily quest for current user
  async fetchQuest(): Promise<QuestInfo | null> {
    return apiRequest<QuestInfo>(`${QUEST_API_URL}/daily`);
  },

  async listQuests(page = 0, size = 10): Promise<QuestInfo[] | null> {
    const raw = await apiRequest<QuestInfo[] | unknown>(
      `${QUEST_API_URL}?page=${page}&size=${size}&sortBy=createdAt&sortDirection=DESC`,
    );
    if (!raw) return null;
    if (!Array.isArray(raw)) return null;
    return raw as QuestInfo[];
  },

  async createQuest(title: string, description: string): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}`, {
      method: 'POST',
      body: { title, description },
      expectStatus: 201,
    });
  },

  async likeQuest(id: string): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}/${id}/like`, { method: 'POST' });
  },

  async unlikeQuest(id: string): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}/${id}/like`, { method: 'DELETE' });
  },

  async dislikeQuest(id: string): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}/${id}/dislike`, { method: 'POST' });
  },

  async undislikeQuest(id: string): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}/${id}/dislike`, { method: 'DELETE' });
  },

  async countRemainingRerolls(): Promise<number> {
    const value = await apiRequest<number | string | { rerollsRemaining?: number }>(
      `${QUEST_API_URL}/daily/rerolls`,
    );
    if (value === null || value === undefined) return 0;
    if (typeof value === 'object' && value !== null && 'rerollsRemaining' in value) {
      const n = Number(value.rerollsRemaining);
      return Number.isFinite(n) ? n : 0;
    }
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
  },

  async rerollQuest(): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}/daily/reroll`, { method: 'POST' });
  },

  async reportQuest(questUuid: string, reason: string): Promise<boolean> {
    return apiRequestOk(`${REPORT_API_URL}`, {
      method: 'POST',
      body: {
        description: reason,
        entityId: questUuid,
        type: 'QUEST',
        reason: 'OTHER',
      },
      expectStatus: [200, 201],
    });
  },
};
