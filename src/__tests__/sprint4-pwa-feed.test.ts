import manifest from '../../public/manifest.json';
import { VIDEO_API_URL } from '../constants/api';
import { VideoService } from '../lib/api/video-service';
import { AuthService } from '../lib/auth/auth-service';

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

describe('Sprint 4 — Following Feed, Deep Link Lookup & PWA Packaging', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
    jest.spyOn(AuthService, 'getUserToken').mockResolvedValue('test-token');
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    jest.spyOn(AuthService, 'logout').mockResolvedValue(undefined);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('VideoService.fetchFollowing', () => {
    it('calls /videos/following and returns parsed followed videos', async () => {
      const fetchMock = jest.fn().mockResolvedValue(
        mockJsonResponse(200, {
          content: [
            {
              uuid: 'vid-follow-1',
              title: 'Morning Run',
              username: 'alice',
              upVotes: 5,
              downVotes: 0,
            },
          ],
        }),
      );
      globalThis.fetch = fetchMock;

      const list = await VideoService.fetchFollowing(0, 20);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(`${VIDEO_API_URL}/following?page=0&size=20`);
      expect(list).toHaveLength(1);
      expect(list![0].uuid).toBe('vid-follow-1');
      expect(list![0].username).toBe('alice');
    });

    it('preserves empty list when /videos/following returns 200 with empty content', async () => {
      const fetchMock = jest.fn().mockResolvedValue(mockJsonResponse(200, { content: [] }));
      globalThis.fetch = fetchMock;

      const list = await VideoService.fetchFollowing();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(list).toEqual([]);
    });

    it('falls back to global /videos only when /videos/following returns null (error/404)', async () => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(mockJsonResponse(404, { error: 'Not found' }))
        .mockResolvedValueOnce(
          mockJsonResponse(200, {
            content: [{ uuid: 'vid-fallback-1', title: 'Fallback', username: 'bob' }],
          }),
        );
      globalThis.fetch = fetchMock;

      const list = await VideoService.fetchFollowing(1, 15);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][0]).toBe(`${VIDEO_API_URL}/following?page=1&size=15`);
      expect(fetchMock.mock.calls[1][0]).toBe(`${VIDEO_API_URL}?page=1&size=15`);
      expect(list).toHaveLength(1);
      expect(list![0].uuid).toBe('vid-fallback-1');
    });
  });

  describe('VideoService.getVideo', () => {
    it('fetches video details for a deep-link UUID and strips _720p/.mp4 suffixes', async () => {
      const fetchMock = jest.fn().mockResolvedValue(
        mockJsonResponse(200, {
          uuid: 'abc-123',
          title: 'Deep Link Video',
          username: 'carol',
        }),
      );
      globalThis.fetch = fetchMock;

      const video = await VideoService.getVideo('abc-123_720p.mp4');
      expect(fetchMock.mock.calls[0][0]).toBe(`${VIDEO_API_URL}/abc-123`);
      expect(video?.uuid).toBe('abc-123');
      expect(video?.title).toBe('Deep Link Video');
      expect(video?.username).toBe('carol');
    });

    it('returns null when video does not exist (404) or UUID is empty', async () => {
      globalThis.fetch = jest.fn().mockResolvedValue(mockJsonResponse(404, {}));

      expect(await VideoService.getVideo('missing-uuid')).toBeNull();
      expect(await VideoService.getVideo('   ')).toBeNull();
    });
  });

  describe('PWA manifest, icons, and service worker', () => {
    const publicDir = path.resolve(process.cwd(), 'public');

    it('contains valid standalone manifest.json and referenced PNG/Apple icons', () => {
      expect(manifest.name).toBe('DayQuest');
      expect(manifest.display).toBe('standalone');
      expect(manifest.start_url).toBe('/');
      expect(manifest.icons.map((i) => i.sizes)).toEqual(
        expect.arrayContaining(['192x192', '512x512']),
      );

      for (const icon of manifest.icons) {
        const iconPath = path.join(publicDir, icon.src.replace(/^\//, ''));
        expect(fs.existsSync(iconPath)).toBe(true);
      }
      expect(fs.existsSync(path.join(publicDir, 'apple-touch-icon.png'))).toBe(true);
      expect(fs.existsSync(path.join(publicDir, 'offline.html'))).toBe(true);
    });

    it('service worker avoids caching cross-origin, range, and video stream requests', () => {
      const sw = fs.readFileSync(path.join(publicDir, 'sw.js'), 'utf8');
      expect(sw).toContain('url.origin !== self.location.origin');
      expect(sw).toContain("request.headers.has('range')");
      expect(sw).toContain('/offline.html');
      expect(sw).toContain('.mp4');
    });
  });
});
