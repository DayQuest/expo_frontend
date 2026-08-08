import { API_BASE_URL, USER_API_URL } from '@/constants/api';
import {
  clearSession,
  getSession,
  SessionKeys,
  setLoggedInFlag,
  setSessionUser,
} from '@/lib/auth/session';
import { storage } from '@/lib/storage';

export type TriState = true | false | null;

type JsonBody = Record<string, unknown> | string | number | unknown[];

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

export const AuthService = {
  async getAuthHeaders(): Promise<Record<string, string>> {
    const { token } = await getSession();
    return {
      Authorization: `Bearer ${token ?? ''}`,
      'Content-Type': 'application/json',
    };
  },

  async getUserToken() {
    return (await getSession()).token;
  },

  async getUserUUID() {
    return (await getSession()).uuid;
  },

  async getCurrentUser() {
    return (await getSession()).username;
  },

  async isLoggedIn() {
    return (await getSession()).isLoggedIn;
  },

  /**
   * Re-validates stored UUID + token (Flutter SplashScreen gate).
   * true = ok, false = invalid session, null = network error
   */
  async uuidAuth(): Promise<TriState> {
    const { uuid, token } = await getSession();
    if (!uuid) return false;

    // Flutter sends Authorization as raw token (no Bearer) on this endpoint.
    const response = await request(`${USER_API_URL}/auth`, {
      body: uuid,
      headers: {
        Authorization: token ?? 'NONE',
      },
    });

    if (!response) return null;
    if (response.status === 200) return true;
    return false;
  },

  /**
   * true = registered, false = failed (e.g. taken), null = invalid beta key
   */
  async register(
    username: string,
    email: string,
    password: string,
    betaKey: string,
  ): Promise<TriState> {
    const response = await request(`${USER_API_URL}/register`, {
      body: { username, email, password, betaKey },
    });

    if (!response) return false;
    if (response.status === 200) return true;

    const body = (await response.text()).trim();
    if (response.status === 406 && body === 'Invalid beta key') {
      return null;
    }
    return false;
  },

  /**
   * true = credentials accepted + session stored,
   * false = invalid credentials,
   * null = network / 5xx
   */
  async login(username: string, password: string): Promise<TriState> {
    const response = await request(`${USER_API_URL}/login`, {
      body: { username, password },
    });

    if (!response) return null;
    if (isServerError(response.status)) return null;
    if (response.status !== 200) return false;

    let data: { uuid?: string; token?: string };
    try {
      data = await response.json();
    } catch {
      return false;
    }

    if (!data.uuid || !data.token) return false;

    await setSessionUser(username, data.uuid, data.token);
    await setLoggedInFlag(true);
    return true;
  },

  async logout() {
    await clearSession();
  },

  /** Email verification code from register flow. Body is a raw JSON number. */
  async verify(code: number): Promise<boolean> {
    const response = await request(`${USER_API_URL}/verify`, {
      body: code,
    });
    if (!response || response.status !== 200) return false;

    const uuid = (await response.text()).replace(/^"|"$/g, '');
    if (uuid) {
      const session = await getSession();
      if (session.username && session.token) {
        await setSessionUser(session.username, uuid, session.token);
      } else {
        await storage.setItem(SessionKeys.userUUID, uuid);
      }
    }
    return true;
  },

  async forgotPassword(email: string): Promise<boolean> {
    const response = await request(`${API_BASE_URL}/api/users/forgot-password`, {
      body: { email },
    });
    return Boolean(response && response.status === 200);
  },

  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    const response = await request(`${API_BASE_URL}/api/auth/reset-password`, {
      body: { token, newPassword },
    });
    return Boolean(response && response.status === 200);
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<boolean> {
    const { token } = await getSession();
    const response = await request(`${USER_API_URL}/password`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token ?? ''}` },
      body: { oldPassword, newPassword },
    });
    return Boolean(response && response.status === 200);
  },

  async deleteAccount(password: string): Promise<boolean> {
    const { token } = await getSession();
    const response = await request(USER_API_URL, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token ?? ''}` },
      body: { password },
    });
    if (response?.status === 200) {
      await clearSession();
      return true;
    }
    return false;
  },
};
