import { AUTH_API_URL, USER_API_URL } from '@/constants/api';
import {
  clearSession,
  getSession,
  setLoggedInFlag,
  setSessionUser,
  setTokens,
} from '@/lib/auth/session';

// true = ok, false = invalid, null = network / server error
export type TriState = true | false | null;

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

  async register(username: string, email: string, password: string): Promise<TriState> {
    const response = await request(`${AUTH_API_URL}/register`, {
      body: {
        username: username.trim(),
        email: email.trim(),
        password,
      },
    });

    if (!response) return null;
    if (response.status === 200) return true;
    return false;
  },

  async login(username: string, password: string): Promise<TriState> {
    const cleanUser = username.trim();
    if (!cleanUser || !password) return false;

    // Wipe previous identity before writing a new one
    await clearSession();

    const response = await request(`${AUTH_API_URL}/login`, {
      body: { username: cleanUser, password },
    });

    if (!response) return null;
    if (isServerError(response.status)) return null;
    if (response.status !== 200) return false;

    let data: LoginPayload;
    try {
      data = await response.json();
    } catch {
      return false;
    }

    if (data.success === false) return false;

    const userId = data.userId ?? data.uuid;
    const accessToken = (data.tokens?.accessToken ?? data.token)?.trim();
    const refreshToken = (data.tokens?.refreshToken ?? null)?.trim() || null;
    const sessionUsername = (data.username ?? cleanUser).trim();

    if (!userId || !accessToken) return false;

    // New API token object must include refresh
    if (data.tokens && !refreshToken) return false;

    try {
      await setSessionUser(sessionUsername, String(userId), accessToken, refreshToken);
      await setLoggedInFlag(true);
    } catch {
      await clearSession();
      return false;
    }

    // Drop session if server already rejects the new token
    const verified = await validateTokenPair(accessToken, String(userId));
    if (verified === false) {
      await clearSession();
      return false;
    }
    // null after login = brief network blip — keep tokens
    return true;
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
    const { token } = await getSession();
    const auth = token ? bearer(token) : null;
    if (auth) {
      await request(`${AUTH_API_URL}/logout`, {
        headers: { Authorization: auth },
      });
    }
    await clearSession();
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
};
