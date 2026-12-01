import { Platform } from 'react-native';

import { APP_WEB_URL, CDN_BADGE_URL, USER_API_URL } from '../constants/api';
import { BadgeService, badgeAssetUrl } from '../lib/api/badge-service';
import { buildVideoShareUrl, downloadAndShareVideo } from '../lib/api/download-service';
import { FriendService } from '../lib/api/friend-service';
import { QuestService } from '../lib/api/quest-service';
import { ReportService } from '../lib/api/report-service';
import {
  getStreakMotivationKey,
  getStreakTier,
  StreakService,
} from '../lib/api/streak-service';
import {
  bumpAvatarVersion,
  profilePictureUrl,
  UserService,
} from '../lib/api/user-service';
import { AuthService } from '../lib/auth/auth-service';

function mockJsonResponse(status: number, data: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (data === undefined ? '' : JSON.stringify(data)),
    json: async () => data,
  } as unknown as Response;
}

describe('Sprint 3 services', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
    jest.spyOn(AuthService, 'getUserToken').mockResolvedValue('test-token');
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    jest.spyOn(AuthService, 'logout').mockResolvedValue(undefined);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('FriendService', () => {
    it('returns empty array on 404 from /users/search', async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 404,
      } as Response);

      const results = await FriendService.searchUsers('nobody');
      expect(results).toEqual([]);
    });

    it('enriches friends without otherUsername using UserService.fetchByUuid', async () => {
      globalThis.fetch = jest.fn().mockImplementation((url: string) => {
        if (url.includes('/friends?page=0')) {
          return Promise.resolve(
            mockJsonResponse(200, {
              content: [
                {
                  id: 'f-1',
                  userUuid: 'u-me',
                  friendUuid: 'u-friend',
                  otherUserUuid: 'u-friend',
                  otherUsername: null,
                  status: 'ACCEPTED',
                },
              ],
            }),
          );
        }
        if (url.includes('/users/u-friend')) {
          return Promise.resolve(mockJsonResponse(200, { username: 'alice' }));
        }
        return Promise.resolve(mockJsonResponse(404, {}));
      });

      const list = await FriendService.listFriends();
      expect(list).toHaveLength(1);
      expect(list?.[0].otherUsername).toBe('alice');
    });

    it('handles sendRequest, acceptRequest, declineRequest, removeFriend, and getStatus', async () => {
      globalThis.fetch = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/friends/request/u-2') && init?.method === 'POST') {
          return Promise.resolve(
            mockJsonResponse(201, {
              id: 'fs-1',
              userUuid: 'u-1',
              friendUuid: 'u-2',
              otherUserUuid: 'u-2',
              status: 'PENDING',
            }),
          );
        }
        if (url.endsWith('/friends/fs-1/accept') && init?.method === 'POST') {
          return Promise.resolve(mockJsonResponse(200, { message: 'accepted' }));
        }
        if (url.endsWith('/friends/fs-1/decline') && init?.method === 'POST') {
          return Promise.resolve(mockJsonResponse(200, { message: 'declined' }));
        }
        if (url.endsWith('/friends/u-2') && init?.method === 'DELETE') {
          return Promise.resolve(mockJsonResponse(200, { message: 'removed' }));
        }
        if (url.endsWith('/friends/status/u-2')) {
          return Promise.resolve(mockJsonResponse(200, { status: 'NONE' }));
        }
        return Promise.resolve(mockJsonResponse(404, {}));
      });

      const created = await FriendService.sendRequest('u-2');
      expect(created?.status).toBe('PENDING');
      expect(await FriendService.acceptRequest('fs-1')).toBe(true);
      expect(await FriendService.declineRequest('fs-1')).toBe(true);
      expect(await FriendService.removeFriend('u-2')).toBe(true);
      expect((await FriendService.getStatus('u-2')).status).toBe('NONE');
    });
  });

  describe('UserService profile edit & avatar cache-busting', () => {
    it('builds gateway profile picture URL and appends ?v= after bumpAvatarVersion', () => {
      const fresh = profilePictureUrl('janedoe');
      expect(fresh).toBe(`${USER_API_URL}/profilepicture/janedoe`);

      bumpAvatarVersion('janedoe', 1700000000000);
      expect(profilePictureUrl('janedoe')).toBe(
        `${USER_API_URL}/profilepicture/janedoe?v=1700000000000`,
      );
    });

    it('handles updateEmail 200, 401 (without logout), and 409', async () => {
      const logoutSpy = jest.spyOn(AuthService, 'logout');

      globalThis.fetch = jest.fn().mockResolvedValueOnce(mockJsonResponse(401, 'Invalid password'));
      const wrongPass = await UserService.updateEmail('new@dayquest.de', 'bad');
      expect(wrongPass.ok).toBe(false);
      expect(wrongPass.status).toBe(401);
      expect(logoutSpy).not.toHaveBeenCalled();

      globalThis.fetch = jest.fn().mockResolvedValueOnce(mockJsonResponse(409, 'Email already taken'));
      const conflict = await UserService.updateEmail('taken@dayquest.de', 'good');
      expect(conflict.ok).toBe(false);
      expect(conflict.status).toBe(409);

      globalThis.fetch = jest.fn().mockResolvedValueOnce(mockJsonResponse(200, 'Email updated'));
      const success = await UserService.updateEmail('ok@dayquest.de', 'good');
      expect(success.ok).toBe(true);
    });

    it('rejects unsupported image extensions before uploading avatar', async () => {
      const fetchMock = jest.fn();
      globalThis.fetch = fetchMock;

      const res = await UserService.uploadProfilePicture({
        uri: 'file:///tmp/avatar.gif',
        fileName: 'avatar.gif',
        mimeType: 'image/gif',
      });
      expect(res.ok).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('StreakService & BadgeService', () => {
    it('computes streak tiers and motivation keys across ranges', () => {
      expect(getStreakTier(0)).toBe(0);
      expect(getStreakTier(2)).toBe(1);
      expect(getStreakTier(5)).toBe(2);
      expect(getStreakTier(10)).toBe(3);

      expect(getStreakMotivationKey(0, 0)).toBe('streak.motivation0a');
      expect(getStreakMotivationKey(3, 1)).toBe('streak.motivation1b');
      expect(getStreakMotivationKey(9, 0)).toBe('streak.motivation2a');
    });

    it('fetches streak leaderboards and resolves missing usernames', async () => {
      globalThis.fetch = jest.fn().mockImplementation((url: string) => {
        if (url.includes('/streaks/leaderboard')) {
          return Promise.resolve(
            mockJsonResponse(200, {
              content: [{ id: 's1', userUuid: 'u-99', currentStreak: 12, longestStreak: 15 }],
            }),
          );
        }
        if (url.includes('/users/u-99')) {
          return Promise.resolve(mockJsonResponse(200, { username: 'streakking' }));
        }
        return Promise.resolve(mockJsonResponse(404, {}));
      });

      const board = await StreakService.getLeaderboard();
      expect(board).toHaveLength(1);
      expect(board?.[0].username).toBe('streakking');
      expect(board?.[0].currentStreak).toBe(12);
    });

    it('builds badge CDN URL without .png suffix and parses badge lists', async () => {
      expect(badgeAssetUrl({ id: 'first-quest' })).toBe(`${CDN_BADGE_URL}/first-quest`);
      expect(badgeAssetUrl({ id: 'x', iconUrl: 'https://cdn.example.com/custom.png' })).toBe(
        'https://cdn.example.com/custom.png',
      );

      globalThis.fetch = jest.fn().mockResolvedValue(
        mockJsonResponse(200, [{ id: 'b-1', name: 'Starter', description: 'First video' }]),
      );
      const badges = await BadgeService.getAllBadges();
      expect(badges).toEqual([{ id: 'b-1', name: 'Starter', description: 'First video', iconUrl: undefined }]);
    });
  });

  describe('QuestService, ReportService & DownloadService', () => {
    it('passes sortBy to listQuests, supports deleteQuest, and posts quest comments', async () => {
      const fetchMock = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes('/quests?page=0&size=10&sortBy=score&sortDirection=DESC')) {
          return Promise.resolve(mockJsonResponse(200, [{ uuid: 'q-1', title: 'Test', score: 5 }]));
        }
        if (url.endsWith('/quests/q-1') && init?.method === 'DELETE') {
          return Promise.resolve(mockJsonResponse(200, 'Quest deleted successfully'));
        }
        if (url.endsWith('/comments') && init?.method === 'POST') {
          return Promise.resolve(mockJsonResponse(201, { id: 'c-1' }));
        }
        return Promise.resolve(mockJsonResponse(404, {}));
      });
      globalThis.fetch = fetchMock;

      const list = await QuestService.listQuests(0, 10, 'score', 'DESC');
      expect(list?.[0].uuid).toBe('q-1');
      expect(await QuestService.deleteQuest('q-1')).toBe(true);
      expect(await QuestService.postQuestComment('q-1', 'Great idea!')).toBe(true);
    });

    it('submits bug reports with type BUG to /reports', async () => {
      const fetchMock = jest.fn().mockResolvedValue(mockJsonResponse(201, { id: 'r-1' }));
      globalThis.fetch = fetchMock;

      const ok = await ReportService.submitBugReport({
        description: 'Player freezes on Safari',
        reason: 'BUG_REPORT',
      });
      expect(ok).toBe(true);
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(String(init.body))).toEqual({
        description: 'Player freezes on Safari',
        entityId: null,
        type: 'BUG',
        reason: 'BUG_REPORT',
      });
    });

    it('builds shareable web video URLs and performs Web blob download', async () => {
      expect(buildVideoShareUrl('abc-123.mp4')).toBe(`${APP_WEB_URL}/video/abc-123`);

      const originalPlatform = Platform.OS;
      const originalCreateObjectURL = URL.createObjectURL;
      const originalRevokeObjectURL = URL.revokeObjectURL;
      const originalDocument = globalThis.document;

      Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
      URL.createObjectURL = jest.fn().mockReturnValue('blob:mock-url');
      URL.revokeObjectURL = jest.fn();

      const clickSpy = jest.fn();
      const mockAnchor = {
        href: '',
        download: '',
        style: { display: '' },
        click: clickSpy,
      };
      (globalThis as unknown as { document: unknown }).document = {
        createElement: jest.fn().mockReturnValue(mockAnchor),
        body: {
          appendChild: jest.fn(),
          removeChild: jest.fn(),
        },
      };

      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        blob: async () => new Blob(['video-bytes'], { type: 'video/mp4' }),
      } as unknown as Response);

      try {
        const res = await downloadAndShareVideo({
          url: 'https://cdn.dayquest.de/video/vid1.mp4',
          title: 'My Quest',
          uuid: 'vid1',
        });
        expect(res.ok).toBe(true);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(mockAnchor.download).toBe('dayquest-vid1.mp4');
      } finally {
        Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
        (globalThis as unknown as { document: unknown }).document = originalDocument;
      }
    });
  });
});
