import { isBetaGateEnabled } from '../constants/api';
import { apiRequest } from '../lib/api/client';
import { AuthService } from '../lib/auth/auth-service';
import {
  clearSession,
  getSession,
  setGuestMode,
  setLoggedInFlag,
  setSessionUser,
} from '../lib/auth/session';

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

describe('Sprint 2 Auth: Guest Mode, Beta Gate & 2FA', () => {
  let fetchMock: jest.Mock;

  beforeEach(async () => {
    await clearSession();
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  it('manages guest session transitions and upgrade to signed-in session', async () => {
    await setGuestMode(true);
    let snap = await getSession();
    expect(snap.isGuest).toBe(true);
    expect(snap.isLoggedIn).toBe(false);

    await setSessionUser('alice', 'uuid-1', 'access-1', 'refresh-1');
    await setLoggedInFlag(true);
    snap = await getSession();
    expect(snap.isGuest).toBe(false);
    expect(snap.isLoggedIn).toBe(true);
    expect(snap.username).toBe('alice');

    await clearSession();
    snap = await getSession();
    expect(snap.isGuest).toBe(false);
    expect(snap.isLoggedIn).toBe(false);
  });

  it('does not clear guest session when an unauthenticated request receives 401', async () => {
    await setGuestMode(true);
    fetchMock.mockResolvedValueOnce(mockResponse(401, { error: 'Unauthorized' }));

    const result = await apiRequest('https://apiv2.dayquest.de/quests/daily');
    expect(result).toBeNull();

    const snap = await getSession();
    expect(snap.isGuest).toBe(true);
    expect(snap.isLoggedIn).toBe(false);
  });

  it('evaluates EXPO_PUBLIC_BETA_GATE defaults and validates beta keys', async () => {
    expect(isBetaGateEnabled(undefined)).toBe(true);
    expect(isBetaGateEnabled('true')).toBe(true);
    expect(isBetaGateEnabled('false')).toBe(false);
    expect(isBetaGateEnabled('FALSE')).toBe(false);

    fetchMock.mockResolvedValueOnce(mockResponse(200, 'true'));
    expect(await AuthService.validateBetaKey('BETA-1234')).toBe(true);

    fetchMock.mockResolvedValueOnce(mockResponse(200, 'false'));
    expect(await AuthService.validateBetaKey('BAD-KEY')).toBe(false);

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await AuthService.validateBetaKey('BETA-1234')).toBeNull();
  });

  it('forwards betaKey on register and maps HTTP 406 to invalid_beta_key', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse(406, 'Invalid beta key'));
    const failed = await AuthService.register('alice', 'alice@example.com', 'password123', 'BAD');
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.reason).toBe('invalid_beta_key');
    }

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      username: 'alice',
      email: 'alice@example.com',
      password: 'password123',
      betaKey: 'BAD',
    });
  });

  it('handles 2FA login challenge without storing tokens until verify succeeds', async () => {
    fetchMock.mockResolvedValueOnce(
      mockResponse(200, {
        success: true,
        requiresTwoFactor: true,
        twoFactorMethod: 'TOTP',
        challengeToken: 'challenge-xyz',
        username: 'alice',
      }),
    );

    const loginRes = await AuthService.login('alice', 'password123');
    expect(loginRes).toEqual({
      status: 'two_factor_required',
      challengeToken: 'challenge-xyz',
      method: 'TOTP',
      username: 'alice',
    });
    expect((await getSession()).isLoggedIn).toBe(false);

    fetchMock.mockResolvedValueOnce(mockResponse(401, { success: false, message: 'Invalid code' }));
    const badVerify = await AuthService.verifyTwoFactorLogin('challenge-xyz', '000000');
    expect(badVerify.status).toBe('error');
    expect((await getSession()).isLoggedIn).toBe(false);

    fetchMock.mockResolvedValueOnce(
      mockResponse(200, {
        success: true,
        userId: 'uuid-alice',
        username: 'alice',
        tokens: {
          accessToken: 'jwt-access',
          refreshToken: 'jwt-refresh',
        },
      }),
    );
    fetchMock.mockResolvedValueOnce(mockResponse(200, 'true'));

    const goodVerify = await AuthService.verifyTwoFactorLogin('challenge-xyz', '123456');
    expect(goodVerify.status).toBe('success');
    const snap = await getSession();
    expect(snap.isLoggedIn).toBe(true);
    expect(snap.username).toBe('alice');
    expect(snap.token).toBe('jwt-access');
  });
});
