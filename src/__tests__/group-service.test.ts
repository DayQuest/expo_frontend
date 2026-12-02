import { GROUPS_API_URL, QUEST_API_URL, VIDEO_API_URL } from '../constants/api';
import { GroupService, parseGroup } from '../lib/api/group-service';
import { UserService } from '../lib/api/user-service';
import { AuthService } from '../lib/auth/auth-service';

function mockResponse(status: number, data?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (data === undefined ? '' : JSON.stringify(data)),
    json: async () => data,
  } as unknown as Response;
}

describe('GroupService', () => {
  const originalFetch = globalThis.fetch;
  const groupId = '11111111-1111-1111-1111-111111111111';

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

  it('parses a group and ignores junk members', () => {
    const group = parseGroup({
      id: groupId,
      name: 'Crew',
      ownerUuid: 'o',
      memberCount: 2,
      myRole: 'OWNER',
      members: [{ userUuid: 'o', role: 'OWNER' }, { role: 'MEMBER' }, null],
    });
    expect(group?.name).toBe('Crew');
    expect(group?.myRole).toBe('OWNER');
    expect(group?.members).toEqual([{ userUuid: 'o', role: 'OWNER' }]);
    expect(parseGroup({ name: 'no id' })).toBeNull();
  });

  it('fills in member usernames when loading one group', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(
      mockResponse(200, { id: groupId, name: 'Crew', members: [{ userUuid: 'u1', role: 'MEMBER' }] }),
    );
    jest.spyOn(UserService, 'fetchByUuid').mockResolvedValue({ username: 'anna' } as never);

    const group = await GroupService.get(groupId);

    expect(globalThis.fetch).toHaveBeenCalledWith(`${GROUPS_API_URL}/${groupId}`, expect.anything());
    expect(group?.members[0].username).toBe('anna');
  });

  it('tells an empty pool (204) apart from a failed request', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(mockResponse(204));
    await expect(GroupService.today(groupId)).resolves.toEqual({ ok: true, quest: null });

    globalThis.fetch = jest.fn().mockResolvedValue(mockResponse(503, { error: 'down' }));
    await expect(GroupService.today(groupId)).resolves.toEqual({ ok: false, quest: null });

    globalThis.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(GroupService.today(groupId)).resolves.toEqual({ ok: false, quest: null });
  });

  it("returns today's quest", async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(
      mockResponse(200, { date: '2026-12-02', quest: { uuid: 'q1', groupUuid: groupId, title: 'Sing' } }),
    );
    const today = await GroupService.today(groupId);
    expect(globalThis.fetch).toHaveBeenCalledWith(`${QUEST_API_URL}/groups/${groupId}/today`, expect.anything());
    expect(today.quest?.title).toBe('Sing');
  });

  it('posts a pool quest and expects 201', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(mockResponse(201, { uuid: 'q2', title: 'Dance' }));
    const quest = await GroupService.addQuest(groupId, '  Dance ', '');
    const [, init] = (globalThis.fetch as jest.Mock).mock.calls[0];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ title: 'Dance', description: null });
    expect(quest?.uuid).toBe('q2');
  });

  it('reads the group feed with an optional quest filter and keeps the uploader uuid', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(
      mockResponse(200, [{ uuid: 'v1', userUuid: 'u1', questUuid: 'q1', filePath: 'v1.mp4' }]),
    );
    const videos = await GroupService.videos(groupId, 'q1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${VIDEO_API_URL}/groups/${groupId}?questUuid=q1`,
      expect.anything(),
    );
    expect(videos?.[0].userUuid).toBe('u1');
  });

  it('returns null when the group list fails', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(mockResponse(500));
    await expect(GroupService.listMine()).resolves.toBeNull();
  });
});
