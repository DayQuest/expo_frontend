import { ALGORITHM_URL, APP_WEB_URL, CDN_PROFILE_URL, VIDEO_API_URL } from '../constants/api';
import { ALGORITHM_TIMEOUT_MS, VideoService } from '../lib/api/video-service';
import { AuthService } from '../lib/auth/auth-service';
import { buildProfileMeta, buildVideoMeta } from '../lib/web-seo';

type NodeFs = {
  existsSync: (p: string) => boolean;
  readFileSync: (p: string, enc: 'utf8') => string;
};
type NodePath = {
  join: (...parts: string[]) => string;
  resolve: (...parts: string[]) => string;
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as NodeFs;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('path') as NodePath;

function mockJsonResponse(status: number, data: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (data === undefined ? '' : JSON.stringify(data)),
    json: async () => data,
  } as unknown as Response;
}

describe('Sprint 6 — Algorithm Fallback & Web SEO Metadata', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
    jest.spyOn(AuthService, 'getUserToken').mockResolvedValue('test-token');
    jest.spyOn(AuthService, 'getUserUUID').mockResolvedValue('user-uuid-1');
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    jest.spyOn(AuthService, 'logout').mockResolvedValue(undefined);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('VideoService.fetchForYou fallback resilience', () => {
    it('falls back to GET /videos when algorithm endpoint fails DNS/network', async () => {
      const fetchMock = jest
        .fn()
        .mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND algorithm.dayquest.de'))
        .mockResolvedValueOnce(
          mockJsonResponse(200, {
            content: [{ uuid: 'vid-dns-fallback', title: 'Fallback Clip', username: 'luca' }],
          }),
        );
      globalThis.fetch = fetchMock;

      const list = await VideoService.fetchForYou(10);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][0]).toBe(`${ALGORITHM_URL}/nextVideos`);
      expect(fetchMock.mock.calls[1][0]).toBe(`${VIDEO_API_URL}?page=0&size=10`);
      expect(list).toHaveLength(1);
      expect(list![0].uuid).toBe('vid-dns-fallback');
    });

    it('falls back to GET /videos when algorithm endpoint returns 503', async () => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(mockJsonResponse(503, { error: 'Service Unavailable' }))
        .mockResolvedValueOnce(
          mockJsonResponse(200, {
            content: [{ uuid: 'vid-503-fallback', title: '503 Fallback', username: 'alex' }],
          }),
        );
      globalThis.fetch = fetchMock;

      const list = await VideoService.fetchForYou(5);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toBe(`${VIDEO_API_URL}?page=0&size=5`);
      expect(list![0].uuid).toBe('vid-503-fallback');
    });

    it('falls back to GET /videos when algorithm endpoint returns empty list', async () => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(mockJsonResponse(200, { videos: [] }))
        .mockResolvedValueOnce(
          mockJsonResponse(200, {
            content: [{ uuid: 'vid-empty-fallback', title: 'Empty Fallback', username: 'sam' }],
          }),
        );
      globalThis.fetch = fetchMock;

      const list = await VideoService.fetchForYou(8);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toBe(`${VIDEO_API_URL}?page=0&size=8`);
      expect(list![0].uuid).toBe('vid-empty-fallback');
    });

    it('attaches AbortSignal to algorithm request and falls back when aborted', async () => {
      jest.useFakeTimers();
      let capturedSignal: AbortSignal | undefined;

      const fetchMock = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === `${ALGORITHM_URL}/nextVideos`) {
          capturedSignal = init?.signal ?? undefined;
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new Error('Aborted'));
            });
          });
        }
        return Promise.resolve(
          mockJsonResponse(200, {
            content: [{ uuid: 'vid-timeout-fallback', title: 'Timeout Fallback', username: 'mia' }],
          }),
        );
      });
      globalThis.fetch = fetchMock;

      const promise = VideoService.fetchForYou(6);
      await jest.advanceTimersByTimeAsync(ALGORITHM_TIMEOUT_MS + 50);
      const list = await promise;

      expect(capturedSignal).toBeDefined();
      expect(capturedSignal?.aborted).toBe(true);
      expect(fetchMock.mock.calls[1][0]).toBe(`${VIDEO_API_URL}?page=0&size=6`);
      expect(list).toHaveLength(1);
      expect(list![0].uuid).toBe('vid-timeout-fallback');
    });
  });

  describe('Web SEO & Open Graph builders and static files', () => {
    it('builds video metadata with title, username, and thumbnail fallback', () => {
      const full = buildVideoMeta({
        uuid: 'vid-123',
        title: 'Sunrise Jog',
        username: 'alice',
        thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
      });
      expect(full.title).toBe('Sunrise Jog (@alice) · DayQuest');
      expect(full.type).toBe('video.other');
      expect(full.url).toBe(`${APP_WEB_URL}/video/vid-123`);
      expect(full.image).toBe('https://cdn.example.com/thumb.jpg');
      expect(full.twitterCard).toBe('summary_large_image');

      const minimal = buildVideoMeta({ uuid: 'vid-456' });
      expect(minimal.title).toBe('DayQuest Video · DayQuest');
      expect(minimal.image).toBe(`${APP_WEB_URL}/icon-512.png`);
    });

    it('builds profile metadata with CDN avatar image and profile URL', () => {
      const meta = buildProfileMeta({ username: 'bob_quest' });
      expect(meta.title).toBe('@bob_quest · DayQuest');
      expect(meta.type).toBe('profile');
      expect(meta.url).toBe(`${APP_WEB_URL}/user/bob_quest`);
      expect(meta.image).toBe(`${CDN_PROFILE_URL}/bob_quest`);
      expect(meta.twitterCard).toBe('summary');
    });

    it('ships robots.txt and Open Graph/Twitter tags in +html.tsx', () => {
      const robots = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');
      expect(robots).toContain('Allow: /');
      expect(robots).toContain('Disallow: /settings');

      const htmlTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/app/+html.tsx'), 'utf8');
      expect(htmlTsx).toContain('property="og:title"');
      expect(htmlTsx).toContain('property="og:image"');
      expect(htmlTsx).toContain('name="twitter:card"');
      expect(htmlTsx).toContain('rel="canonical"');
    });
  });
});
