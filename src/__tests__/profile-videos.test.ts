import { VIDEO_API_URL } from '../constants/api';
import { UserService } from '../lib/api/user-service';
import { AuthService } from '../lib/auth/auth-service';

describe('profile videos (UX-007)', () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({ 'Content-Type': 'application/json' });
    const body = [{ uuid: 'v1', title: 'Grape', username: 'luca' }];
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("loads a user's public videos from video-service", async () => {
    const videos = await UserService.fetchUserVideos('u-1');

    expect(String(fetchMock.mock.calls[0][0])).toBe(`${VIDEO_API_URL}/user/u-1`);
    expect(videos?.map((v) => v.uuid)).toEqual(['v1']);
  });

  it('returns null when the request fails, so the caller keeps what it had', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: async () => '' });
    expect(await UserService.fetchUserVideos('u-1')).toBeNull();
  });
});
