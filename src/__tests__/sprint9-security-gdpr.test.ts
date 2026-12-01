import { AUTH_API_URL, LEGALS_API_URL, USER_API_URL } from '../constants/api';
import { getLegalDocUrl, getLegalOfflineFallback, LEGAL_DOCS } from '../constants/legal';
import { AuthService } from '../lib/auth/auth-service';
import { clearSession, getSession, setLoggedInFlag, setSessionUser } from '../lib/auth/session';

jest.mock('../lib/auth/secure-tokens', () => {
  const store = new Map<string, string>();
  return {
    getSecureItem: async (key: string) => (store.has(key) ? store.get(key)! : null),
    setSecureItem: async (key: string, value: string) => {
      store.set(key, value);
      return true;
    },
    deleteSecureItem: async (key: string) => {
      store.delete(key);
    },
    isSecureTokenStoreAvailable: () => true,
  };
});

const originalFetch = globalThis.fetch;

function mockResponse(status: number, body: unknown): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
  } as unknown as Response;
}

describe('Sprint 9: Session Hardening, GDPR Export & Imprint', () => {
  let fetchMock: jest.Mock;

  beforeEach(async () => {
    await clearSession();
    await setSessionUser('alice', 'uuid-alice', 'access-123', 'refresh-456');
    await setLoggedInFlag(true);
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(async () => {
    await clearSession();
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('sends refreshToken in POST /auth/logout body and clears local session', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse(200, 'Logged out successfully'));

    await AuthService.logout();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${AUTH_API_URL}/logout`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ refreshToken: 'refresh-456' });

    const snap = await getSession();
    expect(snap.isLoggedIn).toBe(false);
    expect(snap.token).toBeNull();
  });

  it('lists active sessions via GET /auth/sessions', async () => {
    const mockSessions = [
      { id: 'sess-1', deviceInfo: 'Chrome', ipAddress: '10.0.0.1', current: true },
      { id: 'sess-2', deviceInfo: 'iOS', ipAddress: '10.0.0.2', current: false },
    ];
    fetchMock.mockResolvedValueOnce(mockResponse(200, mockSessions));

    const sessions = await AuthService.listSessions();

    expect(sessions).toEqual(mockSessions);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${AUTH_API_URL}/sessions`);
    expect(init.method).toBe('GET');
  });

  it('revokes a specific session via DELETE /auth/sessions/{id}', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse(200, { revoked: true }));

    await expect(AuthService.revokeSession('sess-2')).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${AUTH_API_URL}/sessions/sess-2`);
    expect(init.method).toBe('DELETE');
  });

  it('revokes all other sessions via POST /auth/sessions/revoke-all?keepCurrent=true', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse(200, { revokedCount: 3 }));

    await expect(AuthService.revokeAllOtherSessions()).resolves.toEqual({
      ok: true,
      revokedCount: 3,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${AUTH_API_URL}/sessions/revoke-all?keepCurrent=true`);
    expect(init.method).toBe('POST');
  });

  it('exports personal data as formatted JSON via GET /users/me/export', async () => {
    fetchMock.mockResolvedValueOnce(
      mockResponse(200, { formatVersion: '1.0', account: { username: 'alice' } }),
    );

    const res = await AuthService.exportUserData();

    expect(res.ok).toBe(true);
    expect(res.json).toContain('"username": "alice"');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${USER_API_URL}/me/export`);
    expect(init.method).toBe('GET');
  });

  it('exposes DE/EN imprint legal metadata and offline fallback', () => {
    expect(LEGAL_DOCS.imprint.titleKey).toBe('settings.imprint');
    expect(getLegalDocUrl('imprint', 'de')).toBe(`${LEGALS_API_URL}/imprint?lang=de`);
    expect(getLegalDocUrl('imprint', 'en')).toBe(`${LEGALS_API_URL}/imprint?lang=en`);
    expect(getLegalOfflineFallback('imprint', 'de')).toContain('Impressum');
    expect(getLegalOfflineFallback('imprint', 'en')).toContain('Imprint');
  });
});
