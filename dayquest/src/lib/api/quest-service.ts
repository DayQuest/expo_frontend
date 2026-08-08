import { API_BASE_URL, QUEST_API_URL, USER_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { AuthService } from '@/lib/auth/auth-service';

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

  async fetchQuest(): Promise<QuestInfo | null> {
    const uuid = (await AuthService.getUserUUID()) ?? '';
    if (!uuid) return null;
    return apiRequest<QuestInfo>(`${QUEST_API_URL}/${uuid}`);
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
    const uuid = (await AuthService.getUserUUID()) ?? 'NONE';
    return apiRequestOk(`${QUEST_API_URL}/create`, {
      method: 'POST',
      body: { uuid, title, description },
      expectStatus: 201,
    });
  },

  async likeQuest(id: string): Promise<boolean> {
    const userUuid = await AuthService.getUserUUID();
    return apiRequestOk(`${QUEST_API_URL}/like`, {
      method: 'POST',
      body: { uuid: id, userUuid },
    });
  },

  async unlikeQuest(id: string): Promise<boolean> {
    const userUuid = await AuthService.getUserUUID();
    return apiRequestOk(`${QUEST_API_URL}/like`, {
      method: 'DELETE',
      body: { uuid: id, userUuid },
    });
  },

  async dislikeQuest(id: string): Promise<boolean> {
    const userUuid = await AuthService.getUserUUID();
    return apiRequestOk(`${QUEST_API_URL}/dislike`, {
      method: 'POST',
      body: { uuid: id, userUuid },
    });
  },

  async undislikeQuest(id: string): Promise<boolean> {
    const userUuid = await AuthService.getUserUUID();
    return apiRequestOk(`${QUEST_API_URL}/dislike`, {
      method: 'DELETE',
      body: { uuid: id, userUuid },
    });
  },

  async countRemainingRerolls(): Promise<number> {
    const value = await apiRequest<number | string>(`${USER_API_URL}/rerolls`);
    if (value === null || value === undefined) return 0;
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
  },

  async rerollQuest(): Promise<boolean> {
    const uuid = (await AuthService.getUserUUID()) ?? '';
    return apiRequestOk(`${USER_API_URL}/rerollQuest`, {
      method: 'POST',
      body: uuid,
    });
  },

  async reportQuest(questUuid: string, reason: string): Promise<boolean> {
    return apiRequestOk(`${API_BASE_URL}/api/reports/create`, {
      method: 'POST',
      body: {
        description: reason,
        entityId: questUuid,
        type: 'QUEST',
      },
    });
  },
};
