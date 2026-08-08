import { AuthService } from '@/lib/auth/auth-service';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

type RequestOptions = {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
};

/**
 * Authenticated JSON client mirroring Flutter ApiService.getAuthHeaders + managedRequest.
 * Returns null on network failure or non-200 (unless expectStatus overrides).
 */
export async function apiRequest<T = unknown>(
  url: string,
  options: RequestOptions & { expectStatus?: number | number[] } = {},
): Promise<T | null> {
  try {
    const authHeaders = await AuthService.getAuthHeaders();
    const response = await fetch(url, {
      method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
      headers: {
        ...authHeaders,
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    const expected = options.expectStatus ?? 200;
    const ok = Array.isArray(expected)
      ? expected.includes(response.status)
      : response.status === expected;

    if (!ok) return null;

    const text = await response.text();
    if (!text) return null as T;

    try {
      return JSON.parse(text) as T;
    } catch {
      // Some endpoints return a raw string/number body
      return text as unknown as T;
    }
  } catch {
    return null;
  }
}

/** Boolean endpoints: success = expected HTTP status (default 200) */
export async function apiRequestOk(
  url: string,
  options: RequestOptions & { expectStatus?: number | number[] } = {},
): Promise<boolean> {
  try {
    const authHeaders = await AuthService.getAuthHeaders();
    const response = await fetch(url, {
      method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
      headers: {
        ...authHeaders,
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const expected = options.expectStatus ?? 200;
    return Array.isArray(expected)
      ? expected.includes(response.status)
      : response.status === expected;
  } catch {
    return false;
  }
}
