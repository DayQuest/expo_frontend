import {
  ALGORITHM_URL,
  COMMENT_API_URL,
  REPORT_API_URL,
  VIDEO_API_URL,
} from '@/constants/api';
import { apiRequest, apiRequestOk } from '@/lib/api/client';
import { AuthService } from '@/lib/auth/auth-service';
import { parseFeedVideo, type FeedVideo } from '@/lib/models/video';

export type VideoComment = {
  username?: string;
  content?: string;
  [key: string]: unknown;
};

type VoteAction = 'like' | 'unlike' | 'dislike' | 'undislike';

function cleanVideoId(id: string) {
  let clean = id.trim();
  clean = clean.replace(/_(720|360)p\./, '.');
  if (clean.endsWith('.mp4')) clean = clean.slice(0, -4);
  return clean;
}

async function getVideoDetails(videoId: string): Promise<FeedVideo | null> {
  const id = cleanVideoId(videoId);
  if (!id) return null;
  const raw = await apiRequest<Record<string, unknown>>(`${VIDEO_API_URL}/${id}`);
  if (!raw) {
    return parseFeedVideo({ uuid: id, filePath: `${id}.mp4`, title: 'Recommended Video' });
  }
  return parseFeedVideo(raw);
}

async function fetchAlgorithmIds(count = 10): Promise<string[]> {
  const token = await AuthService.getUserToken();
  const userId = await AuthService.getUserUUID();

  try {
    const response = await fetch(`${ALGORITHM_URL}/nextVideos`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ userId, count }),
    });
    if (!response.ok) return [];

    const data = await response.json();
    if (Array.isArray(data?.videos)) {
      return data.videos.map((item: unknown) => String(item)).filter(Boolean);
    }
    if (Array.isArray(data)) {
      return data.map((item: unknown) => String(item)).filter(Boolean);
    }
    return [];
  } catch {
    return [];
  }
}

function pageContent(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object' && Array.isArray((raw as { content?: unknown }).content)) {
    return (raw as { content: unknown[] }).content;
  }
  return [];
}

export const VideoService = {
  // For You — algorithm IDs + video details
  async fetchForYou(count = 10): Promise<FeedVideo[]> {
    const ids = await fetchAlgorithmIds(count);
    if (ids.length === 0) {
      // Algorithm down — gateway list fallback
      const raw = await apiRequest<unknown>(`${VIDEO_API_URL}?page=0&size=${count}`);
      return pageContent(raw)
        .map((item) => parseFeedVideo((item ?? {}) as Record<string, unknown>))
        .filter((v) => v.uuid && v.uuid !== 'default_video');
    }

    const detailed = await Promise.all(ids.slice(0, count).map((id) => getVideoDetails(id)));
    return detailed.filter((v): v is FeedVideo => Boolean(v));
  },

  async fetchFollowing(): Promise<FeedVideo[]> {
    // No /following route — recent videos fallback
    const raw = await apiRequest<unknown>(`${VIDEO_API_URL}?page=0&size=20`);
    return pageContent(raw)
      .map((item) => parseFeedVideo((item ?? {}) as Record<string, unknown>))
      .filter((v) => v.uuid && v.uuid !== 'default_video');
  },

  async vote(videoUuid: string, action: VoteAction): Promise<boolean> {
    const isUpvote = action === 'like' || action === 'unlike';
    // Same vote type again toggles off
    return apiRequestOk(`${VIDEO_API_URL}/${videoUuid}/vote?isUpvote=${isUpvote}`, {
      method: 'POST',
    });
  },

  async getComments(videoUuid: string): Promise<VideoComment[]> {
    const raw = await apiRequest<unknown>(`${COMMENT_API_URL}/video/${videoUuid}?page=0&size=50`);
    const items = pageContent(raw);
    return items.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        ...row,
        username: row.username != null ? String(row.username) : undefined,
        content: row.content != null ? String(row.content) : undefined,
      };
    });
  },

  async postComment(videoUuid: string, content: string): Promise<boolean> {
    return apiRequestOk(`${COMMENT_API_URL}`, {
      method: 'POST',
      body: {
        content,
        entityId: videoUuid,
        entityType: 'VIDEO',
      },
      expectStatus: [200, 201],
    });
  },

  async reportVideo(videoUuid: string, reason: string): Promise<boolean> {
    return apiRequestOk(`${REPORT_API_URL}`, {
      method: 'POST',
      body: {
        description: reason,
        entityId: videoUuid,
        type: 'VIDEO',
        reason: 'OTHER',
      },
      expectStatus: [200, 201],
    });
  },
};
