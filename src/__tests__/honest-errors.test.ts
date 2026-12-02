import { applyQuestVote } from '../components/quest/quest-vote';
import { FriendService } from '../lib/api/friend-service';
import { QuestService } from '../lib/api/quest-service';
import { UserService } from '../lib/api/user-service';
import { VideoService } from '../lib/api/video-service';
import { AuthService } from '../lib/auth/auth-service';

function mockJsonResponse(status: number, data: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (data === undefined ? '' : JSON.stringify(data)),
    json: async () => data,
  } as unknown as Response;
}

/**
 * List loads must tell "failed" (null) apart from "empty" ([]), so screens can
 * show an error with retry instead of a misleading "nothing here yet".
 */
describe('list services: failure is null, empty is []', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.spyOn(AuthService, 'getAuthHeaders').mockResolvedValue({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
    jest.spyOn(AuthService, 'getUserToken').mockResolvedValue('test-token');
    jest.spyOn(AuthService, 'getUserUUID').mockResolvedValue('me');
    jest.spyOn(AuthService, 'refreshAccessToken').mockResolvedValue(false);
    jest.spyOn(AuthService, 'logout').mockResolvedValue(undefined);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const serverError = () => jest.fn().mockResolvedValue(mockJsonResponse(500, undefined));
  const networkDown = () => jest.fn().mockRejectedValue(new TypeError('Network request failed'));
  const emptyPage = () => jest.fn().mockResolvedValue(mockJsonResponse(200, { content: [] }));

  it.each([
    ['500', serverError],
    ['network error', networkDown],
  ])('fetchForYou returns null on %s', async (_label, make) => {
    globalThis.fetch = make();
    expect(await VideoService.fetchForYou(5)).toBeNull();
  });

  it('fetchForYou returns null when the algorithm answers but every detail lookup fails', async () => {
    globalThis.fetch = jest.fn(async (url: string) =>
      String(url).endsWith('/nextVideos')
        ? mockJsonResponse(200, { videos: ['a', 'b'] })
        : mockJsonResponse(500, undefined),
    ) as unknown as typeof fetch;
    expect(await VideoService.fetchForYou(2)).toBeNull();
  });

  it('fetchFollowing returns null when both the endpoint and its fallback fail', async () => {
    globalThis.fetch = serverError();
    expect(await VideoService.fetchFollowing()).toBeNull();
  });

  it('fetchFollowing returns [] for a real empty page', async () => {
    globalThis.fetch = emptyPage();
    expect(await VideoService.fetchFollowing()).toEqual([]);
  });

  it('video comments: null on failure, [] when empty', async () => {
    globalThis.fetch = serverError();
    expect(await VideoService.getComments('v1')).toBeNull();
    globalThis.fetch = emptyPage();
    expect(await VideoService.getComments('v1')).toEqual([]);
  });

  it('quest comments: null on failure, [] when empty', async () => {
    globalThis.fetch = networkDown();
    expect(await QuestService.getQuestComments('q1')).toBeNull();
    globalThis.fetch = emptyPage();
    expect(await QuestService.getQuestComments('q1')).toEqual([]);
  });

  it('follower lists: null on failure, [] when empty', async () => {
    globalThis.fetch = serverError();
    expect(await UserService.listFollowers('u1')).toBeNull();
    expect(await UserService.listFollowing('u1')).toBeNull();
    globalThis.fetch = jest.fn().mockResolvedValue(mockJsonResponse(200, []));
    expect(await UserService.listFollowers('u1')).toEqual([]);
  });

  it('user search: 404 means no matches ([]), 500 and network errors mean failed (null)', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(mockJsonResponse(404, undefined));
    expect(await FriendService.searchUsers('nobody')).toEqual([]);
    globalThis.fetch = serverError();
    expect(await FriendService.searchUsers('nobody')).toBeNull();
    globalThis.fetch = networkDown();
    expect(await FriendService.searchUsers('nobody')).toBeNull();
  });
});

describe('applyQuestVote', () => {
  const base = { uuid: 'q', likes: 3, dislikes: 1, liked: false, disliked: false };

  it('like adds one and updates the score', () => {
    expect(applyQuestVote(base, 'like')).toMatchObject({ liked: true, likes: 4, score: 3 });
  });

  it('liking a disliked quest moves the vote', () => {
    const disliked = { ...base, disliked: true };
    expect(applyQuestVote(disliked, 'like')).toMatchObject({
      liked: true,
      disliked: false,
      likes: 4,
      dislikes: 0,
      score: 4,
    });
  });

  it('toggling twice returns to the original counts', () => {
    const twice = applyQuestVote(applyQuestVote(base, 'dislike'), 'dislike');
    expect(twice).toMatchObject({ liked: false, disliked: false, likes: 3, dislikes: 1 });
  });

  it('never goes below zero', () => {
    expect(applyQuestVote({ uuid: 'q', liked: true, likes: 0 }, 'like').likes).toBe(0);
  });
});
