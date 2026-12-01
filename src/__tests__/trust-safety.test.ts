import { FRIENDS_API_URL, REPORT_API_URL } from '../constants/api';
import { BlockService } from '../lib/api/block-service';
import { ReportService } from '../lib/api/report-service';
import { AuthService } from '../lib/auth/auth-service';

function mockJsonResponse(status: number, data: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (data === undefined ? '' : JSON.stringify(data)),
    json: async () => data,
  } as unknown as Response;
}

describe('Trust & safety services', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    jest.spyOn(AuthService, 'logout').mockResolvedValue(undefined);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('BlockService', () => {
    it('blocks a user with POST /friends/block/{uuid}', async () => {
      const fetchMock = jest.fn().mockResolvedValue(mockJsonResponse(200, { message: 'User blocked' }));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      await expect(BlockService.block('user-1')).resolves.toBe(true);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${FRIENDS_API_URL}/block/user-1`);
      expect(init.method).toBe('POST');
    });

    it('unblocks a user with DELETE /friends/block/{uuid}', async () => {
      const fetchMock = jest.fn().mockResolvedValue(mockJsonResponse(200, { message: 'User unblocked' }));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      await expect(BlockService.unblock('user-1')).resolves.toBe(true);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${FRIENDS_API_URL}/block/user-1`);
      expect(init.method).toBe('DELETE');
    });

    it('parses block status', async () => {
      globalThis.fetch = jest.fn().mockResolvedValue(
        mockJsonResponse(200, { blocked: true, blockedBy: false, hidden: true }),
      ) as unknown as typeof fetch;

      await expect(BlockService.getStatus('user-1')).resolves.toEqual({
        blocked: true,
        blockedBy: false,
        hidden: true,
      });
    });

    it('lists blocked accounts and resolves usernames', async () => {
      globalThis.fetch = jest.fn().mockImplementation((url: string) => {
        if (url.includes('/friends/blocked?page=0')) {
          return Promise.resolve(
            mockJsonResponse(200, {
              content: [{ id: 'b-1', blockedUuid: 'u-blocked', createdAt: '2026-11-30T10:00:00' }],
            }),
          );
        }
        if (url.endsWith('/users/u-blocked')) {
          return Promise.resolve(mockJsonResponse(200, { username: 'spammer' }));
        }
        return Promise.resolve(mockJsonResponse(404, {}));
      }) as unknown as typeof fetch;

      const result = await BlockService.listBlocked();
      expect(result).toEqual([
        expect.objectContaining({ blockedUuid: 'u-blocked', username: 'spammer' }),
      ]);
    });

    it('returns a UUID set of hidden users', async () => {
      globalThis.fetch = jest
        .fn()
        .mockResolvedValue(mockJsonResponse(200, ['a', 'b'])) as unknown as typeof fetch;

      const hidden = await BlockService.getHiddenIds();
      expect(hidden.has('a')).toBe(true);
      expect(hidden.has('b')).toBe(true);
      expect(hidden.size).toBe(2);
    });
  });

  describe('ReportService', () => {
    it('reports a comment with COMMENT type', async () => {
      const fetchMock = jest.fn().mockResolvedValue(mockJsonResponse(201, { id: 'r-1' }));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      await expect(ReportService.reportComment('comment-1', 'Harassment')).resolves.toBe(true);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(REPORT_API_URL);
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      expect(body).toEqual({
        description: 'Harassment',
        entityId: 'comment-1',
        type: 'COMMENT',
        reason: 'OTHER',
      });
    });

    it('does not submit an empty comment report', async () => {
      const fetchMock = jest.fn();
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      await expect(ReportService.reportComment('comment-1', '   ')).resolves.toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('AuthService.register terms', () => {    it('sends acceptedTerms in the registration payload', async () => {
      const fetchMock = jest.fn().mockResolvedValue(mockJsonResponse(200, 'Registered Successfully'));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const result = await AuthService.register('newuser', 'new@example.com', 'password123', undefined, true);

      expect(result).toEqual({ ok: true });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      expect(body.acceptedTerms).toBe(true);
    });

    it('maps a terms validation error', async () => {
      globalThis.fetch = jest
        .fn()
        .mockResolvedValue(mockJsonResponse(400, 'Terms acceptance required')) as unknown as typeof fetch;

      const result = await AuthService.register('newuser', 'new@example.com', 'password123');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe('terms');
        expect(result.message).toContain('Terms acceptance required');
      }
    });
  });
});
