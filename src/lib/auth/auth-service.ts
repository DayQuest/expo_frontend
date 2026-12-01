import { AUTH_API_URL, USER_API_URL } from '@/constants/api';
import {
  clearSession,
  getSession,
  setGuestMode,
  setLoggedInFlag,
  setSessionUser,
  setTokens,
} from '@/lib/auth/session';

// true = ok, false = invalid, null = network / server error
export type TriState = true | false | null;

export type TwoFactorMethod = 'NONE' | 'TOTP' | 'EMAIL';

export type LoginResult =
  | { status: 'success' }
  | {
      status: 'two_factor_required';
      challengeToken: string;
      method: TwoFactorMethod;
      username: string;
    }
  | { status: 'error'; message?: string }
  | { status: 'network_error' };

export type RegisterResult =
  | { ok: true }
  | {
      ok: false;
      reason: 'network' | 'invalid_beta_key' | 'taken' | 'validation' | 'terms' | 'unknown';
      message?: string;
    };

export type TwoFactorStatus = {
  enabled: boolean;
  method: TwoFactorMethod;
  remainingRecoveryCodes: number;
};

export type TermsStatus = {
  version: string;
  acceptedVersion: string;
  requiresAcceptance: boolean;
};

export type UserSessionInfo = {
  id: string;
  deviceInfo?: string | null;
  ipAddress?: string | null;
  createdAt?: string | null;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  current: boolean;
};

export type TwoFactorSetupData = {
  method: TwoFactorMethod;
  secretKey?: string | null;
  otpauthUrl?: string | null;
  message?: string | null;
};

export type TwoFactorEnableResult = {
  enabled: boolean;
  method: TwoFactorMethod;
  recoveryCodes: string[];
};

type JsonBody = Record<string, unknown> | string | number | unknown[];

type AuthTokens = {
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
};

type LoginPayload = {
  success?: boolean;
  userId?: string;
  username?: string;
  tokens?: AuthTokens;
  message?: string;
  uuid?: string;
  token?: string;
  requiresTwoFactor?: boolean;
  twoFactorMethod?: TwoFactorMethod | string;
  challengeToken?: string;
};

async function request(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: JsonBody;
    headers?: Record<string, string>;
  } = {},
): Promise<Response | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=UTF-8',
      ...options.headers,
    };

    return await fetch(url, {
      method: options.method ?? 'POST',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    return null;
  }
}

function isServerError(status: number) {
  return status >= 500 && status <= 599;
}

function bearer(token: string) {
  const trimmed = token.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('Bearer ') ? trimmed : `Bearer ${trimmed}`;
}

async function readErrorText(response: Response): Promise<string | undefined> {
  try {
    const raw = (await response.text()).trim();
    if (!raw) return undefined;
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown };
      if (parsed?.error) return String(parsed.error);
      if (parsed?.message) return String(parsed.message);
    } catch {
      // Plain text error body
    }
    return raw;
  } catch {
    return undefined;
  }
}

async function validateTokenPair(accessToken: string, uuid: string): Promise<TriState> {
  const auth = bearer(accessToken);
  if (!auth) return false;

  const response = await request(`${AUTH_API_URL}/token/validate`, {
    body: uuid,
    headers: { Authorization: auth },
  });

  if (!response) return null;
  // 401/403 → hard invalid
  if (response.status === 401 || response.status === 403) return false;
  if (isServerError(response.status)) return null;
  if (response.status !== 200) return false;

  const text = (await response.text()).trim();
  if (text === 'true') return true;
  if (text === 'false') return false;
  try {
    return JSON.parse(text) === true;
  } catch {
    return false;
  }
}

async function finalizeLoginPayload(
  data: LoginPayload,
  fallbackUsername: string,
): Promise<LoginResult> {
  if (data.success === false) {
    return { status: 'error', message: data.message };
  }

  const userId = data.userId ?? data.uuid;
  const accessToken = (data.tokens?.accessToken ?? data.token)?.trim();
  const refreshToken = (data.tokens?.refreshToken ?? null)?.trim() || null;
  const sessionUsername = (data.username ?? fallbackUsername).trim();

  if (!userId || !accessToken) {
    return { status: 'error', message: data.message };
  }

  // New API token object must include refresh
  if (data.tokens && !refreshToken) {
    return { status: 'error', message: data.message };
  }

  try {
    await setSessionUser(sessionUsername, String(userId), accessToken, refreshToken);
    await setLoggedInFlag(true);
  } catch {
    await clearSession();
    return { status: 'error' };
  }

  // Drop session if server already rejects the new token
  const verified = await validateTokenPair(accessToken, String(userId));
  if (verified === false) {
    await clearSession();
    return { status: 'error' };
  }
  // null after login = brief network blip — keep tokens
  return { status: 'success' };
}

export const AuthService = {
  async getAuthHeaders(): Promise<Record<string, string>> {
    const { token } = await getSession();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const auth = token ? bearer(token) : null;
    // Never send empty Authorization
    if (auth) headers.Authorization = auth;
    return headers;
  },

  async getUserToken() {
    return (await getSession()).token;
  },

  async getRefreshToken() {
    return (await getSession()).refreshToken;
  },

  async getUserUUID() {
    return (await getSession()).uuid;
  },

  async getCurrentUser() {
    return (await getSession()).username;
  },

  // Flag + uuid + access token required
  async isLoggedIn() {
    return (await getSession()).isLoggedIn;
  },

  async isGuest() {
    return (await getSession()).isGuest;
  },

  async enterGuestMode() {
    await setGuestMode(true);
  },

  async exitGuestMode() {
    await setGuestMode(false);
  },

  // Splash / foreground gate — null keeps cached session
  async uuidAuth(): Promise<TriState> {
    const { uuid, token } = await getSession();
    if (!uuid || !token) return false;

    const first = await validateTokenPair(token, uuid);
    if (first === true) return true;
    if (first === null) return null;

    // Access rejected — refresh once then re-check
    const refreshed = await this.refreshAccessToken();
    if (!refreshed) return false;

    const next = await getSession();
    if (!next.token || !next.uuid) return false;
    return validateTokenPair(next.token, next.uuid);
  },

  async validateBetaKey(betaKey: string): Promise<TriState> {
    const trimmed = betaKey.trim();
    if (!trimmed) return false;

    const response = await request(`${AUTH_API_URL}/beta/is-valid`, {
      body: { betaKey: trimmed },
    });
    if (!response) return null;
    if (isServerError(response.status)) return null;
    if (response.status !== 200) return false;

    const text = (await response.text()).trim();
    if (text === 'true') return true;
    if (text === 'false') return false;
    try {
      return JSON.parse(text) === true;
    } catch {
      return false;
    }
  },

  async register(
    username: string,
    email: string,
    password: string,
    betaKey?: string,
    acceptedTerms = false,
  ): Promise<RegisterResult> {
    const trimmedKey = betaKey?.trim();
    const response = await request(`${AUTH_API_URL}/register`, {
      body: {
        username: username.trim(),
        email: email.trim(),
        password,
        ...(acceptedTerms ? { acceptedTerms: true } : {}),
        ...(trimmedKey ? { betaKey: trimmedKey } : {}),
      },
    });

    if (!response) return { ok: false, reason: 'network' };
    if (isServerError(response.status)) return { ok: false, reason: 'network' };
    if (response.status === 200 || response.status === 201) return { ok: true };

    const message = await readErrorText(response);
    if (response.status === 406) {
      return { ok: false, reason: 'invalid_beta_key', message };
    }

    const lower = (message ?? '').toLowerCase();
    if (lower.includes('terms')) {
      return { ok: false, reason: 'terms', message };
    }
    if (
      response.status === 409 ||
      lower.includes('already') ||
      lower.includes('taken') ||
      lower.includes('exists')
    ) {
      return { ok: false, reason: 'taken', message };
    }

    if (response.status === 400) {
      return { ok: false, reason: 'validation', message };
    }

    return { ok: false, reason: 'unknown', message };
  },

  async login(username: string, password: string): Promise<LoginResult> {
    const cleanUser = username.trim();
    if (!cleanUser || !password) return { status: 'error' };

    // Wipe previous identity before writing a new one
    await clearSession();

    const response = await request(`${AUTH_API_URL}/login`, {
      body: { username: cleanUser, password },
    });

    if (!response) return { status: 'network_error' };
    if (isServerError(response.status)) return { status: 'network_error' };
    if (response.status !== 200) {
      return { status: 'error', message: await readErrorText(response) };
    }

    let data: LoginPayload;
    try {
      data = await response.json();
    } catch {
      return { status: 'error' };
    }

    if (data.requiresTwoFactor && data.challengeToken) {
      const rawMethod = String(data.twoFactorMethod ?? 'TOTP').toUpperCase();
      const method: TwoFactorMethod =
        rawMethod === 'EMAIL' ? 'EMAIL' : rawMethod === 'NONE' ? 'NONE' : 'TOTP';
      return {
        status: 'two_factor_required',
        challengeToken: String(data.challengeToken),
        method,
        username: (data.username ?? cleanUser).trim(),
      };
    }

    return finalizeLoginPayload(data, cleanUser);
  },

  async verifyTwoFactorLogin(challengeToken: string, code: string): Promise<LoginResult> {
    const cleanToken = challengeToken.trim();
    const cleanCode = code.trim();
    if (!cleanToken || !cleanCode) return { status: 'error' };

    const response = await request(`${AUTH_API_URL}/2fa/verify`, {
      body: { challengeToken: cleanToken, code: cleanCode },
    });

    if (!response) return { status: 'network_error' };
    if (isServerError(response.status)) return { status: 'network_error' };
    if (response.status !== 200) {
      return { status: 'error', message: await readErrorText(response) };
    }

    let data: LoginPayload;
    try {
      data = await response.json();
    } catch {
      return { status: 'error' };
    }

    return finalizeLoginPayload(data, '');
  },

  async resendTwoFactorLoginCode(
    challengeToken: string,
  ): Promise<{ ok: boolean; message?: string }> {
    const cleanToken = challengeToken.trim();
    if (!cleanToken) return { ok: false };

    const response = await request(`${AUTH_API_URL}/2fa/resend`, {
      body: { challengeToken: cleanToken },
    });
    if (!response) return { ok: false };
    if (response.status === 200) return { ok: true };
    return { ok: false, message: await readErrorText(response) };
  },

  async getTwoFactorStatus(): Promise<TwoFactorStatus | null> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return null;

    const response = await request(`${AUTH_API_URL}/2fa/status`, {
      method: 'GET',
      headers: { Authorization: auth },
    });
    if (!response || response.status !== 200) return null;

    try {
      const data = (await response.json()) as Partial<TwoFactorStatus>;
      return {
        enabled: Boolean(data.enabled),
        method: (data.method as TwoFactorMethod) ?? 'NONE',
        remainingRecoveryCodes: Number(data.remainingRecoveryCodes ?? 0),
      };
    } catch {
      return null;
    }
  },

  async setupTwoFactor(method: 'TOTP' | 'EMAIL'): Promise<TwoFactorSetupData | null> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return null;

    const response = await request(`${AUTH_API_URL}/2fa/setup`, {
      method: 'POST',
      headers: { Authorization: auth },
      body: { method },
    });
    if (!response || response.status !== 200) return null;

    try {
      return (await response.json()) as TwoFactorSetupData;
    } catch {
      return null;
    }
  },

  async enableTwoFactor(
    method: 'TOTP' | 'EMAIL',
    code: string,
  ): Promise<{ ok: boolean; data?: TwoFactorEnableResult; error?: string }> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return { ok: false };

    const response = await request(`${AUTH_API_URL}/2fa/enable`, {
      method: 'POST',
      headers: { Authorization: auth },
      body: { method, code: code.trim() },
    });
    if (!response) return { ok: false };
    if (response.status !== 200) {
      return { ok: false, error: await readErrorText(response) };
    }

    try {
      const data = (await response.json()) as TwoFactorEnableResult;
      return { ok: true, data };
    } catch {
      return { ok: false };
    }
  },

  async requestDisableTwoFactorEmailCode(): Promise<boolean> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return false;

    const response = await request(`${AUTH_API_URL}/2fa/disable/request-code`, {
      method: 'POST',
      headers: { Authorization: auth },
    });
    return Boolean(response && response.status === 200);
  },

  async disableTwoFactor(opts: {
    password?: string;
    code?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return { ok: false };

    const body: Record<string, string> = {};
    if (opts.password) body.password = opts.password;
    if (opts.code?.trim()) body.code = opts.code.trim();

    const response = await request(`${AUTH_API_URL}/2fa/disable`, {
      method: 'POST',
      headers: { Authorization: auth },
      body,
    });
    if (!response) return { ok: false };
    if (response.status === 200) return { ok: true };
    return { ok: false, error: await readErrorText(response) };
  },

  async regenerateRecoveryCodes(opts: {
    password?: string;
    code?: string;
  }): Promise<{ ok: boolean; recoveryCodes?: string[]; error?: string }> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return { ok: false };

    const body: Record<string, string> = {};
    if (opts.password) body.password = opts.password;
    if (opts.code?.trim()) body.code = opts.code.trim();

    const response = await request(`${AUTH_API_URL}/2fa/recovery-codes/regenerate`, {
      method: 'POST',
      headers: { Authorization: auth },
      body,
    });
    if (!response) return { ok: false };
    if (response.status !== 200) {
      return { ok: false, error: await readErrorText(response) };
    }

    try {
      const data = (await response.json()) as { recoveryCodes?: string[] };
      return {
        ok: true,
        recoveryCodes: Array.isArray(data.recoveryCodes) ? data.recoveryCodes : [],
      };
    } catch {
      return { ok: false };
    }
  },

  async refreshAccessToken(): Promise<boolean> {
    const refreshToken = await this.getRefreshToken();
    if (!refreshToken?.trim()) return false;

    const response = await request(`${AUTH_API_URL}/refresh`, {
      body: { refreshToken: refreshToken.trim() },
    });
    if (!response) return false;
    if (response.status === 401 || response.status === 403) {
      await clearSession();
      return false;
    }
    if (response.status !== 200) return false;

    try {
      const data = (await response.json()) as AuthTokens;
      const access = data.accessToken?.trim();
      if (!access) return false;
      await setTokens(access, data.refreshToken?.trim() || refreshToken);
      return true;
    } catch {
      return false;
    }
  },

  async logout() {
    const { token, refreshToken } = await getSession();
    const auth = token ? bearer(token) : null;
    if (auth) {
      await request(`${AUTH_API_URL}/logout`, {
        headers: { Authorization: auth },
        body: refreshToken?.trim() ? { refreshToken: refreshToken.trim() } : undefined,
      });
    }
    await clearSession();
  },

  async listSessions(): Promise<UserSessionInfo[] | null> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return null;

    const response = await request(`${AUTH_API_URL}/sessions`, {
      method: 'GET',
      headers: { Authorization: auth },
    });
    if (!response || response.status !== 200) return null;

    try {
      const data = await response.json();
      return Array.isArray(data) ? (data as UserSessionInfo[]) : [];
    } catch {
      return null;
    }
  },

  async revokeSession(sessionId: string): Promise<boolean> {
    const cleanId = sessionId.trim();
    if (!cleanId) return false;
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return false;

    const response = await request(
      `${AUTH_API_URL}/sessions/${encodeURIComponent(cleanId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: auth },
      },
    );
    return Boolean(response && response.status === 200);
  },

  async revokeAllOtherSessions(): Promise<{ ok: boolean; revokedCount: number }> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return { ok: false, revokedCount: 0 };

    const response = await request(`${AUTH_API_URL}/sessions/revoke-all?keepCurrent=true`, {
      method: 'POST',
      headers: { Authorization: auth },
    });
    if (!response || response.status !== 200) return { ok: false, revokedCount: 0 };

    try {
      const data = (await response.json()) as { revokedCount?: unknown };
      return { ok: true, revokedCount: Number(data.revokedCount ?? 0) };
    } catch {
      return { ok: true, revokedCount: 0 };
    }
  },

  async exportUserData(): Promise<{ ok: boolean; json?: string; error?: string }> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return { ok: false };

    const response = await request(`${USER_API_URL}/me/export`, {
      method: 'GET',
      headers: { Authorization: auth },
    });
    if (!response) return { ok: false };
    if (response.status !== 200) {
      return { ok: false, error: await readErrorText(response) };
    }

    try {
      const raw = await response.text();
      if (!raw.trim()) return { ok: false };
      try {
        const parsed = JSON.parse(raw);
        return { ok: true, json: JSON.stringify(parsed, null, 2) };
      } catch {
        return { ok: true, json: raw };
      }
    } catch {
      return { ok: false };
    }
  },

  // POST /auth/verify?token=...
  async verify(token: string): Promise<boolean> {
    const encoded = encodeURIComponent(token.trim());
    if (!token.trim()) return false;
    const response = await request(`${AUTH_API_URL}/verify?token=${encoded}`, {
      method: 'POST',
    });
    return Boolean(response && response.status === 200);
  },

  async resendVerification(email: string): Promise<boolean> {
    const response = await request(`${AUTH_API_URL}/resend-verification`, {
      body: { email: email.trim() },
    });
    return Boolean(response && response.status === 200);
  },

  async forgotPassword(email: string): Promise<boolean> {
    const response = await request(`${AUTH_API_URL}/forgot-password`, {
      body: { email: email.trim() },
    });
    return Boolean(response && response.status === 200);
  },

  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    const response = await request(`${AUTH_API_URL}/reset-password`, {
      body: { token: token.trim(), newPassword },
    });
    return Boolean(response && response.status === 200);
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<boolean> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return false;
    const response = await request(`${USER_API_URL}/password`, {
      method: 'PUT',
      headers: { Authorization: auth },
      body: { oldPassword, newPassword },
    });
    return Boolean(response && response.status === 200);
  },

  async deleteAccount(password: string): Promise<boolean> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return false;
    const response = await request(USER_API_URL, {
      method: 'DELETE',
      headers: { Authorization: auth },
      body: { password },
    });
    if (response?.status === 200) {
      await clearSession();
      return true;
    }
    return false;
  },

  async getTermsStatus(): Promise<TermsStatus | null> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return null;
    try {
      const response = await fetch(`${AUTH_API_URL}/terms/status`, {
        headers: { Authorization: auth },
      });
      if (!response.ok) return null;
      const data = (await response.json()) as Record<string, unknown>;
      return {
        version: data.version != null ? String(data.version) : '',
        acceptedVersion: data.acceptedVersion != null ? String(data.acceptedVersion) : '',
        requiresAcceptance: Boolean(data.requiresAcceptance),
      };
    } catch {
      return null;
    }
  },

  async acceptTerms(version?: string): Promise<boolean> {
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (!auth) return false;
    try {
      const response = await fetch(`${AUTH_API_URL}/terms/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: auth,
        },
        body: JSON.stringify(version ? { version } : {}),
      });
      return response.ok;
    } catch {
      return false;
    }
  },
};
