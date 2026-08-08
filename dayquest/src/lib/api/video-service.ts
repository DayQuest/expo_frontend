import { ALGORITHM_URL, API_BASE_URL } from '@/constants/api';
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
  const raw = await apiRequest<Record<string, unknown>>(`${API_BASE_URL}/api/videos/${id}`);
  if (!raw) {
    // Minimal fallback so the feed can still attempt CDN playback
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
      return data.map((item) => String(item)).filter(Boolean);
    }
    return [];
  } catch {
    return [];
  }
}

export const VideoService = {
  /** "For You" feed — algorithm IDs enriched with apiv2 video details */
  async fetchForYou(count = 10): Promise<FeedVideo[]> {
    const ids = await fetchAlgorithmIds(count);
    if (ids.length === 0) return [];

    const detailed = await Promise.all(ids.slice(0, count).map((id) => getVideoDetails(id)));
    return detailed.filter((v): v is FeedVideo => Boolean(v));
  },

  async fetchFollowing(): Promise<FeedVideo[]> {
    const raw = await apiRequest<unknown[]>(`${API_BASE_URL}/api/videos/following`);
    if (!raw || !Array.isArray(raw)) return [];
    return raw
      .map((item) => parseFeedVideo((item ?? {}) as Record<string, unknown>))
      .filter((v) => v.uuid && v.uuid !== 'default_video');
  },

  async vote(videoUuid: string, action: VoteAction): Promise<boolean> {
    const uuid = await AuthService.getUserUUID();
    if (!uuid) return false;

    const isUnlike = action === 'unlike';
    const isUndislike = action === 'undislike';
    const isDislike = action === 'dislike' || isUndislike;
    const path = isDislike ? 'dislike' : 'like';
    const method = isUnlike || isUndislike ? 'DELETE' : 'POST';

    return apiRequestOk(`${API_BASE_URL}/api/videos/${videoUuid}/${path}`, {
      method,
      body: { uuid },
    });
  },

  async getComments(videoUuid: string): Promise<VideoComment[]> {
    const raw = await apiRequest<VideoComment[]>(
      `${API_BASE_URL}/api/comments/get/${videoUuid}`,
      { method: 'POST' },
    );
    return Array.isArray(raw) ? raw : [];
  },

  async postComment(videoUuid: string, content: string): Promise<boolean> {
    const userId = await AuthService.getUserUUID();
    return apiRequestOk(`${API_BASE_URL}/api/comments/create`, {
      method: 'POST',
      body: {
        content,
        userId,
        videoId: videoUuid,
      },
    });
  },

  async reportVideo(videoUuid: string, reason: string): Promise<boolean> {
    return apiRequestOk(`${API_BASE_URL}/api/reports/create`, {
      method: 'POST',
      body: {
        description: reason,
        entityId: videoUuid,
        type: 'VIDEO',
      },
    });
  },
};
