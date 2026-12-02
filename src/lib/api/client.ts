import { AuthService } from '@/lib/auth/auth-service';
import { emitSessionExpired } from '@/lib/auth/session-events';
import { logger } from '@/lib/logger';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

type RequestOptions = {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
};

type RequestResult = {
  response: Response;
  retried: boolean;
};

let refreshInFlight: Promise<boolean> | null = null;

async function refreshOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = AuthService.refreshAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function fetchWithAuth(
  url: string,
  options: RequestOptions,
  allowRefresh: boolean,
): Promise<RequestResult | null> {
  try {
    const authHeaders = await AuthService.getAuthHeaders();
    const hadAuth = Boolean(authHeaders.Authorization);
    const response = await fetch(url, {
      method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
      headers: {
        ...authHeaders,
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    // One refresh + retry on 401 only when an auth token was actually sent
    if (response.status === 401 && allowRefresh && hadAuth) {
      const refreshed = await refreshOnce();
      if (refreshed) {
        const retry = await fetchWithAuth(url, options, false);
        if (retry) return { ...retry, retried: true };
      } else {
        await AuthService.logout();
        emitSessionExpired();
      }
    }

    return { response, retried: false };
  } catch (err) {
    const safeUrl = url.split('?')[0];
    logger.warn('api', 'Network request failed', {
      method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
      url: safeUrl,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}

function statusOk(status: number, expected: number | number[]) {
  return Array.isArray(expected) ? expected.includes(status) : status === expected;
}

// Authenticated JSON — null on network / unexpected status
export async function apiRequest<T = unknown>(
  url: string,
  options: RequestOptions & { expectStatus?: number | number[] } = {},
): Promise<T | null> {
  const result = await fetchWithAuth(url, options, true);
  if (!result) return null;

  const expected = options.expectStatus ?? 200;
  if (!statusOk(result.response.status, expected)) {
    logger.warn('api', 'Unexpected API status', {
      method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
      url: url.split('?')[0],
      status: result.response.status,
    });
    return null;
  }

  const text = await result.response.text();
  if (!text) return null as T;

  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/**
 * Authenticated JSON with the status kept, for endpoints where an empty
 * answer (204) means something different from a failure. null = network error.
 */
export async function apiRequestWithStatus<T = unknown>(
  url: string,
  options: RequestOptions = {},
): Promise<{ status: number; data: T | null } | null> {
  const result = await fetchWithAuth(url, options, true);
  if (!result) return null;
  const text = await result.response.text();
  if (!text) return { status: result.response.status, data: null };
  try {
    return { status: result.response.status, data: JSON.parse(text) as T };
  } catch {
    return { status: result.response.status, data: null };
  }
}

// Success = expected HTTP status
export async function apiRequestOk(
  url: string,
  options: RequestOptions & { expectStatus?: number | number[] } = {},
): Promise<boolean> {
  const result = await fetchWithAuth(url, options, true);
  if (!result) return false;
  const expected = options.expectStatus ?? 200;
  if (!statusOk(result.response.status, expected)) {
    logger.warn('api', 'Unexpected API status', {
      method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
      url: url.split('?')[0],
      status: result.response.status,
    });
    return false;
  }
  return true;
}
