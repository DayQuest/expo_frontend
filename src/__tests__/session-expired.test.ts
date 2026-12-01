import { apiRequest } from '../lib/api/client';
import { AuthService } from '../lib/auth/auth-service';
import { onSessionExpired } from '../lib/auth/session-events';

describe('session expiry (UX-012)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer dead-token',
    });
    jest.spyOn(AuthService, 'logout').mockResolvedValue(undefined);
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '',
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('announces an expired session when the refresh is rejected', async () => {
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    const listener = jest.fn();
    const off = onSessionExpired(listener);

    await apiRequest('http://api.test/videos');

    expect(AuthService.logout).toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('stays quiet when the refresh works', async () => {
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(true);
    const listener = jest.fn();
    const off = onSessionExpired(listener);

    await apiRequest('http://api.test/videos');

    expect(listener).not.toHaveBeenCalled();
    off();
  });
});
