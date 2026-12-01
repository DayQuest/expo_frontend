import { STREAK_API_URL } from '../constants/api';
import { uploadVideo } from '../lib/api/video-upload';
import { AuthService } from '../lib/auth/auth-service';

// Minimal XHR stand-in: every send() answers with the configured status.
class FakeXhr {
  static status = 200;
  static responseText = '{"uuid":"video-1"}';
  status = 0;
  responseText = '';
  upload: { onprogress: ((e: unknown) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open() {}
  setRequestHeader() {}
  send() {
    this.status = FakeXhr.status;
    this.responseText = FakeXhr.responseText;
    setTimeout(() => this.onload?.(), 0);
  }
}

describe('uploadVideo records streak activity', () => {
  const originalXhr = globalThis.XMLHttpRequest;
  const originalFetch = globalThis.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getUserToken').mockResolvedValue('test-token');
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"currentStreak":1,"longestStreak":1}',
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    FakeXhr.status = 200;
  });

  afterEach(() => {
    globalThis.XMLHttpRequest = originalXhr;
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const streakCalls = () =>
    fetchMock.mock.calls.filter(([url]) => String(url) === `${STREAK_API_URL}/record`);

  it('posts /streaks/record after a successful quest upload', async () => {
    const result = await uploadVideo('file:///clip.mp4', 'Title', 'Desc', {
      fileName: 'clip.mp4',
      questUuid: 'quest-1',
    });

    expect(result.status).toBe('completed');
    expect(streakCalls()).toHaveLength(1);
    expect(streakCalls()[0][1]).toMatchObject({ method: 'POST' });
  });

  it('does not record a streak when the upload fails', async () => {
    FakeXhr.status = 500;
    const result = await uploadVideo('file:///clip.mp4', 'Title', 'Desc', {
      fileName: 'clip.mp4',
      questUuid: 'quest-1',
    });

    expect(result.status).toBe('failed');
    expect(streakCalls()).toHaveLength(0);
  });

  it('still reports the upload as completed when recording the streak fails', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const result = await uploadVideo('file:///clip.mp4', 'Title', 'Desc', {
      fileName: 'clip.mp4',
      questUuid: 'quest-1',
    });

    expect(result.status).toBe('completed');
  });
});
