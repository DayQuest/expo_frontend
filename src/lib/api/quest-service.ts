import { COMMENT_API_URL, QUEST_API_URL, REPORT_API_URL, USER_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { getActiveLanguage, type SupportedLanguage } from '@/lib/i18n';

export type QuestSortBy = 'createdAt' | 'score' | 'likes';

export type UserInfo = {
  username?: string;
  uuid?: string;
  [key: string]: unknown;
};

export type QuestInfo = {
  uuid?: string;
  creatorUuid?: string;
  creatorUsername?: string;
  title?: string;
  description?: string;
  /** English translation (title/description are German first). */
  titleEn?: string | null;
  descriptionEn?: string | null;
  likes?: number;
  dislikes?: number;
  score?: number;
  videoCount?: number;
  createdAt?: string;
  liked?: boolean;
  /** Only on GET /quests/daily: today's quest video is already uploaded. */
  completedToday?: boolean;
  disliked?: boolean;
  [key: string]: unknown;
};

export type QuestComment = {
  id?: string;
  username?: string;
  content?: string;
  createdAt?: string;
};

/**
 * Quests are German first. In English mode show the English translation when
 * the quest has one; otherwise keep the original text (user suggestions are
 * stored in whatever language they were written in).
 */
export function localizeQuest<T extends QuestInfo | null>(
  quest: T,
  language: SupportedLanguage = getActiveLanguage(),
): T {
  if (!quest || language !== 'en') return quest;
  const titleEn = typeof quest.titleEn === 'string' ? quest.titleEn.trim() : '';
  if (!titleEn) return quest;
  const descriptionEn = typeof quest.descriptionEn === 'string' ? quest.descriptionEn.trim() : '';
  return { ...quest, title: titleEn, description: descriptionEn || quest.description };
}

function pageContent(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object' && Array.isArray((raw as { content?: unknown }).content)) {
    return (raw as { content: unknown[] }).content;
  }
  return [];
}

export const QuestService = {
  async fetchUserData(uuid: string): Promise<UserInfo | null> {
    if (!uuid) return null;
    return apiRequest<UserInfo>(`${USER_API_URL}/${uuid}`);
  },

  // Assigned daily quest for current user
  async fetchQuest(): Promise<QuestInfo | null> {
    return localizeQuest(await apiRequest<QuestInfo>(`${QUEST_API_URL}/daily`));
  },

  // Guest-safe public quest preview (random -> top -> list)
  async fetchGuestQuest(): Promise<QuestInfo | null> {
    const random = await apiRequest<QuestInfo>(`${QUEST_API_URL}/random`);
    if (random?.uuid) return localizeQuest(random);

    const top = await apiRequest<QuestInfo[] | unknown>(`${QUEST_API_URL}/top?limit=1`);
    if (Array.isArray(top) && top[0]) {
      return localizeQuest(top[0] as QuestInfo);
    }

    const listed = await this.listQuests(0, 1);
    return listed && listed[0] ? listed[0] : null;
  },

  async listQuests(
    page = 0,
    size = 10,
    sortBy: QuestSortBy = 'createdAt',
    sortDirection: 'ASC' | 'DESC' = 'DESC',
  ): Promise<QuestInfo[] | null> {
    const raw = await apiRequest<QuestInfo[] | unknown>(
      `${QUEST_API_URL}?page=${page}&size=${size}&sortBy=${encodeURIComponent(sortBy)}&sortDirection=${encodeURIComponent(sortDirection)}`,
    );
    if (!raw) return null;
    if (!Array.isArray(raw)) return null;
    return (raw as QuestInfo[]).map((quest) => localizeQuest(quest));
  },

  async createQuest(title: string, description: string): Promise<boolean> {
    return apiRequestOk(`${QUEST_API_URL}`, {
      method: 'POST',
      body: { title, description },
      expectStatus: 201,
    });
  },

  async deleteQuest(uuid: string): Promise<boolean> {
    if (!uuid) return false;
    return apiRequestOk(`${QUEST_API_URL}/${encodeURIComponent(uuid)}`, {
      method: 'DELETE',
    });
  },

  /** null = could not be loaded; [] = no comments yet. */
  async getQuestComments(questUuid: string): Promise<QuestComment[] | null> {
    if (!questUuid) return [];
    const raw = await apiRequest<unknown>(
      `${COMMENT_API_URL}/quest/${encodeURIComponent(questUuid)}?page=0&size=50`,
    );
    if (raw === null) return null;
    return pageContent(raw).map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        id: row.id != null ? String(row.id) : undefined,
        username: row.username != null ? String(row.username) : undefined,
        content: row.content != null ? String(row.content) : undefined,
        createdAt: row.createdAt != null ? String(row.createdAt) : undefined,
      };
    });
  },

  async postQuestComment(questUuid: string, content: string): Promise<boolean> {
    if (!questUuid || !content.trim()) return false;
    return apiRequestOk(`${COMMENT_API_URL}`, {
      method: 'POST',
      body: {
        content: content.trim(),
        entityId: questUuid,
        entityType: 'QUEST',
      },
      expectStatus: [200, 201],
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
