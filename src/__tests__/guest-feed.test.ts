import { VideoService } from '../lib/api/video-service';
import { AuthService } from '../lib/auth/auth-service';

describe('For You feed for guests (UX-016)', () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getUserToken').mockResolvedValue(null);
    jest.spyOn(AuthService, 'getUserUUID').mockResolvedValue(null);
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({ 'Content-Type': 'application/json' });
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ content: [{ uuid: 'v1', title: 'Clip' }] }),
      json: async () => ({ content: [{ uuid: 'v1', title: 'Clip' }] }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('skips the algorithm service without a token and loads the public list', async () => {
    const videos = await VideoService.fetchForYou(10);

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((u) => u.endsWith('/nextVideos'))).toBe(false);
    expect(videos!.map((v) => v.uuid)).toEqual(['v1']);
  });
});
