import { GROUPS_API_URL, QUEST_API_URL, VIDEO_API_URL } from '@/constants/api';
import { apiRequest, apiRequestOk, apiRequestWithStatus } from '@/lib/api/client';
import { UserService } from '@/lib/api/user-service';
import { parseFeedVideo, type FeedVideo } from '@/lib/models/video';

export type GroupRole = 'OWNER' | 'MEMBER';

export type GroupMember = {
  userUuid: string;
  role: GroupRole;
  username?: string;
};

export type Group = {
  id: string;
  name: string;
  description?: string;
  ownerUuid: string;
  memberCount: number;
  myRole: GroupRole | null;
  members: GroupMember[];
};

export type GroupInvite = {
  id: string;
  groupId: string;
  groupName?: string;
  inviterUuid: string;
  inviteeUuid: string;
};

export type GroupQuest = {
  uuid: string;
  groupUuid: string;
  creatorUuid: string;
  creatorUsername?: string;
  title: string;
  description?: string;
};

/** A friend-group video plus who posted it (to tell who has done today's quest). */
export type GroupVideo = FeedVideo & { userUuid: string };

/** Mirrors the server limit in quest-service (CreateGroupQuestRequest). */
export const GROUP_QUEST_TITLE_MIN = 3;
export const GROUP_QUEST_TITLE_MAX = 100;
export const GROUP_NAME_MAX = 60;

const str = (v: unknown): string => (v != null ? String(v) : '');
const optStr = (v: unknown): string | undefined => (v != null && v !== '' ? String(v) : undefined);

function asObject(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

function asArray(raw: unknown): unknown[] {
  return Array.isArray(raw) ? raw : [];
}

function parseRole(v: unknown): GroupRole | null {
  return v === 'OWNER' || v === 'MEMBER' ? v : null;
}

export function parseGroup(raw: unknown): Group | null {
  const obj = asObject(raw);
  if (!obj || !obj.id) return null;
  const members: GroupMember[] = asArray(obj.members)
    .map(asObject)
    .filter((m): m is Record<string, unknown> => Boolean(m?.userUuid))
    .map((m) => ({ userUuid: str(m.userUuid), role: parseRole(m.role) ?? 'MEMBER' }));
  return {
    id: str(obj.id),
    name: str(obj.name),
    description: optStr(obj.description),
    ownerUuid: str(obj.ownerUuid),
    memberCount: Number(obj.memberCount ?? members.length) || 0,
    myRole: parseRole(obj.myRole),
    members,
  };
}

export function parseInvite(raw: unknown): GroupInvite | null {
  const obj = asObject(raw);
  if (!obj || !obj.id || !obj.groupId) return null;
  return {
    id: str(obj.id),
    groupId: str(obj.groupId),
    groupName: optStr(obj.groupName),
    inviterUuid: str(obj.inviterUuid),
    inviteeUuid: str(obj.inviteeUuid),
  };
}

export function parseGroupQuest(raw: unknown): GroupQuest | null {
  const obj = asObject(raw);
  if (!obj || !obj.uuid || !obj.title) return null;
  return {
    uuid: str(obj.uuid),
    groupUuid: str(obj.groupUuid),
    creatorUuid: str(obj.creatorUuid),
    creatorUsername: optStr(obj.creatorUsername),
    title: str(obj.title),
    description: optStr(obj.description),
  };
}

/** Fills in member usernames; members whose lookup fails keep only their uuid. */
async function withUsernames(members: GroupMember[]): Promise<GroupMember[]> {
  const resolved = await Promise.all(
    members.map(async (m) => {
      try {
        const profile = await UserService.fetchByUuid(m.userUuid);
        return profile?.username ? { ...m, username: String(profile.username) } : m;
      } catch {
        return m;
      }
    }),
  );
  return resolved;
}

const groupUrl = (id: string) => `${GROUPS_API_URL}/${encodeURIComponent(id)}`;
const questUrl = (id: string) => `${QUEST_API_URL}/groups/${encodeURIComponent(id)}`;

/** null = the request failed; [] or a value = it worked. */
export const GroupService = {
  async listMine(): Promise<Group[] | null> {
    const raw = await apiRequest<unknown>(GROUPS_API_URL);
    if (raw === null) return null;
    return asArray(raw).map(parseGroup).filter((g): g is Group => Boolean(g));
  },

  async get(id: string): Promise<Group | null> {
    const group = parseGroup(await apiRequest<unknown>(groupUrl(id)));
    if (!group) return null;
    return { ...group, members: await withUsernames(group.members) };
  },

  async create(name: string, description?: string): Promise<Group | null> {
    const raw = await apiRequest<unknown>(GROUPS_API_URL, {
      method: 'POST',
      body: { name: name.trim(), description: description?.trim() || null },
      expectStatus: 201,
    });
    return parseGroup(raw);
  },

  async listInvites(): Promise<GroupInvite[] | null> {
    const raw = await apiRequest<unknown>(`${GROUPS_API_URL}/invites`);
    if (raw === null) return null;
    return asArray(raw).map(parseInvite).filter((i): i is GroupInvite => Boolean(i));
  },

  async listGroupInvites(groupId: string): Promise<GroupInvite[]> {
    const raw = await apiRequest<unknown>(`${groupUrl(groupId)}/invites`);
    return asArray(raw).map(parseInvite).filter((i): i is GroupInvite => Boolean(i));
  },

  acceptInvite(inviteId: string): Promise<boolean> {
    return apiRequestOk(`${GROUPS_API_URL}/invites/${encodeURIComponent(inviteId)}/accept`, { method: 'POST' });
  },

  declineInvite(inviteId: string): Promise<boolean> {
    return apiRequestOk(`${GROUPS_API_URL}/invites/${encodeURIComponent(inviteId)}/decline`, { method: 'POST' });
  },

  invite(groupId: string, userUuid: string): Promise<boolean> {
    return apiRequestOk(`${groupUrl(groupId)}/invites/${encodeURIComponent(userUuid)}`, {
      method: 'POST',
      expectStatus: 201,
    });
  },

  /** Leave (own uuid) or, as owner, remove a member. */
  removeMember(groupId: string, userUuid: string): Promise<boolean> {
    return apiRequestOk(`${groupUrl(groupId)}/members/${encodeURIComponent(userUuid)}`, { method: 'DELETE' });
  },

  async pool(groupId: string): Promise<GroupQuest[] | null> {
    const raw = await apiRequest<unknown>(`${questUrl(groupId)}/pool`);
    if (raw === null) return null;
    return asArray(raw).map(parseGroupQuest).filter((q): q is GroupQuest => Boolean(q));
  },

  async addQuest(groupId: string, title: string, description?: string): Promise<GroupQuest | null> {
    const raw = await apiRequest<unknown>(`${questUrl(groupId)}/pool`, {
      method: 'POST',
      body: { title: title.trim(), description: description?.trim() || null },
      expectStatus: 201,
    });
    return parseGroupQuest(raw);
  },

  removeQuest(groupId: string, questId: string): Promise<boolean> {
    return apiRequestOk(`${questUrl(groupId)}/pool/${encodeURIComponent(questId)}`, {
      method: 'DELETE',
      expectStatus: 204,
    });
  },

  /**
   * Today's group quest. `quest: null` with `ok: true` means the pool is empty
   * (server answers 204); `ok: false` means the request failed.
   */
  async today(groupId: string): Promise<{ ok: boolean; quest: GroupQuest | null }> {
    const res = await apiRequestWithStatus<unknown>(`${questUrl(groupId)}/today`);
    if (!res) return { ok: false, quest: null };
    if (res.status === 204) return { ok: true, quest: null };
    if (res.status !== 200) return { ok: false, quest: null };
    return { ok: true, quest: parseGroupQuest(asObject(res.data)?.quest) };
  },

  async videos(groupId: string, questUuid?: string): Promise<GroupVideo[] | null> {
    const query = questUuid ? `?questUuid=${encodeURIComponent(questUuid)}` : '';
    const raw = await apiRequest<unknown>(`${VIDEO_API_URL}/groups/${encodeURIComponent(groupId)}${query}`);
    if (raw === null) return null;
    return asArray(raw)
      .map(asObject)
      .filter((v): v is Record<string, unknown> => Boolean(v))
      .map((v) => ({ ...parseFeedVideo(v), userUuid: str(v.userUuid) }));
  },
};
