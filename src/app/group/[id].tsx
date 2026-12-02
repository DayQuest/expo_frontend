import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { useToast } from '@/components/ui/toast';
import { Touchable } from '@/components/ui/touchable';
import { IconSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { FriendService, type FriendshipItem } from '@/lib/api/friend-service';
import {
  GroupService,
  type Group,
  type GroupQuest,
  type GroupVideo,
} from '@/lib/api/group-service';
import { profilePictureUrl, UserService } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

type Loaded = {
  group: Group;
  today: GroupQuest | null;
  todaysVideos: GroupVideo[];
  feed: GroupVideo[];
  poolSize: number;
};

async function loadGroup(id: string): Promise<Loaded | null> {
  const [group, today, feed, pool] = await Promise.all([
    GroupService.get(id),
    GroupService.today(id),
    GroupService.videos(id),
    GroupService.pool(id),
  ]);
  if (!group) return null;
  const todaysVideos = today.quest ? (feed ?? []).filter((v) => v.questUuid === today.quest?.uuid) : [];
  return { group, today: today.quest, todaysVideos, feed: feed ?? [], poolSize: pool?.length ?? 0 };
}

export default function GroupScreen() {
  const { t } = useI18n();
  const toast = useToast();
  const { palette } = useTheme();
  const { username: myUsername } = useAuth();
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);

  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState<FriendshipItem[] | null>(null);
  const [invitedUuids, setInvitedUuids] = useState<Set<string>>(new Set());

  const [myUuid, setMyUuid] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id) return;
    const [result, uuid] = await Promise.all([
      loadGroup(id),
      myUuid || !myUsername ? Promise.resolve(myUuid) : UserService.usernameToUuid(myUsername),
    ]);
    if (uuid) setMyUuid(uuid);
    setFailed(result === null);
    if (result) setData(result);
  }, [id, myUuid, myUsername]);

  // Reload on focus, so coming back from posting shows the new video.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          await reload();
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [reload]),
  );

  const refreshControl = useRefreshControl(refreshing, async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  });

  const me = useMemo(() => data?.group.members.find((m) => m.userUuid === myUuid), [data, myUuid]);
  const isOwner = data?.group.myRole === 'OWNER';
  const doneUuids = useMemo(() => new Set(data?.todaysVideos.map((v) => v.userUuid)), [data]);
  const iAmDone = Boolean(me && doneUuids.has(me.userUuid));

  /** Runs an action once, toasts the outcome, reloads. Destructive ones need a second tap. */
  const run = async (key: string, action: () => Promise<boolean>, success: string, confirm = false) => {
    if (busyKey) return false;
    if (confirm && confirmKey !== key) {
      setConfirmKey(key);
      return false;
    }
    setBusyKey(key);
    try {
      const ok = await action();
      if (!ok) {
        toast.error(t('groups.actionError'));
        return false;
      }
      toast.success(success);
      setConfirmKey(null);
      return true;
    } finally {
      setBusyKey(null);
    }
  };

  const openInvite = async () => {
    setInviteOpen(true);
    if (!data) return;
    const [list, pending] = await Promise.all([
      FriendService.listFriends(0, 100),
      GroupService.listGroupInvites(data.group.id),
    ]);
    setInvitedUuids(new Set(pending.map((i) => i.inviteeUuid)));
    const memberUuids = new Set(data.group.members.map((m) => m.userUuid));
    setFriends((list ?? []).filter((f) => !memberUuids.has(f.otherUserUuid)));
  };

  const record = (quest: GroupQuest) => {
    router.push({
      pathname: '/camera',
      params: {
        questUuid: quest.uuid,
        questTitle: quest.title,
        questDescription: quest.description ?? '',
        groupId: id,
      },
    });
  };

  if (loading) {
    return (
      <Screen contentStyle={styles.screen}>
        <ScreenHeader />
        <SkeletonList rows={4} />
      </Screen>
    );
  }

  if (failed || !data) {
    return (
      <Screen contentStyle={styles.screen}>
        <ScreenHeader />
        {failed && data === null ? (
          <EmptyState icon="group-off" title={t('groups.notFound')} />
        ) : (
          <ErrorState onRetry={reload} />
        )}
      </Screen>
    );
  }

  const { group, today, todaysVideos, feed, poolSize } = data;

  return (
    <Screen scroll refreshControl={refreshControl} contentStyle={styles.screen}>
      <ScreenHeader title={group.name} subtitle={group.description} />

      <Card style={styles.todayCard}>
        <AppText variant="smallBody" tone="body">
          {t('groups.todayTitle')}
        </AppText>
        {today ? (
          <>
            <AppText variant="mediumHeader">{today.title}</AppText>
            {today.description ? (
              <AppText variant="normalBody" tone="body">
                {today.description}
              </AppText>
            ) : null}
            <AppText variant="smallBody" tone={iAmDone ? 'success' : 'body'}>
              {iAmDone
                ? t('groups.youDone')
                : t('groups.doneCount', { done: doneUuids.size, total: group.members.length })}
            </AppText>
            <Button
              label={t('groups.record')}
              icon="videocam"
              variant={iAmDone ? 'outline' : 'primary'}
              onPress={() => record(today)}
            />
          </>
        ) : (
          <AppText variant="normalBody" tone="body">
            {t('groups.poolEmpty')}
          </AppText>
        )}
      </Card>

      <ListRow
        icon="casino"
        title={t('groups.poolOpen', { count: poolSize })}
        onPress={() => router.push({ pathname: '/group/pool/[id]', params: { id: group.id } })}
      />

      <View style={styles.section}>
        <AppText variant="bigBody">{t('groups.feedTitle')}</AppText>
        <View style={styles.hintRow}>
          <MaterialIcons name="lock" size={IconSize.sm} color={palette.body} />
          <AppText variant="smallBody" tone="body">
            {t('groups.privateHint')}
          </AppText>
        </View>
        {feed.length === 0 ? (
          <EmptyState compact icon="videocam" title={t('groups.feedEmpty')} />
        ) : (
          <View style={styles.grid}>
            {feed.map((video) => (
              <Touchable
                key={video.uuid}
                accessibilityLabel={video.title || undefined}
                hitSlop={0}
                style={styles.tile}
                onPress={() =>
                  router.push({
                    pathname: '/video/[uuid]',
                    params: {
                      uuid: video.uuid,
                      uri: video.cdnUrl,
                      thumbnailUrl: video.thumbnailUrl,
                      title: video.title,
                      username: video.username,
                    },
                  })
                }>
                <Image
                  source={{ uri: video.thumbnailUrl }}
                  style={[styles.thumb, { backgroundColor: palette.scnd }]}
                  contentFit="cover"
                  transition={150}
                />
                {todaysVideos.some((v) => v.uuid === video.uuid) ? (
                  <View style={[styles.todayBadge, { backgroundColor: palette.primaryButton }]}>
                    <MaterialIcons name="today" size={12} color={palette.primaryButtonText} />
                  </View>
                ) : null}
              </Touchable>
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="bigBody">{t('groups.membersTitle')}</AppText>
          <Button
            label={t('groups.invite')}
            icon="person-add"
            size="small"
            variant="outline"
            fullWidth={false}
            onPress={openInvite}
          />
        </View>
        {group.members.map((member) => {
          const name = member.username ?? member.userUuid.slice(0, 8);
          const isMe = me?.userUuid === member.userUuid;
          const key = `kick:${member.userUuid}`;
          const done = doneUuids.has(member.userUuid);
          return (
            <ListRow
              key={member.userUuid}
              title={`@${name}`}
              subtitle={member.role === 'OWNER' ? t('groups.owner') : undefined}
              leading={<Avatar uri={profilePictureUrl(name)} name={member.username} />}
              onPress={
                member.username
                  ? () => router.push(`/user/${encodeURIComponent(member.username ?? '')}`)
                  : undefined
              }
              chevron={false}
              trailing={
                <View style={styles.memberTrailing}>
                  {done ? <MaterialIcons name="check-circle" size={IconSize.md} color={palette.success} /> : null}
                  {isOwner && !isMe ? (
                    <Button
                      label={confirmKey === key ? t('friends.removeConfirm') : t('common.remove')}
                      variant={confirmKey === key ? 'danger' : 'subtle'}
                      size="small"
                      fullWidth={false}
                      loading={busyKey === key}
                      onPress={async () => {
                        const ok = await run(
                          key,
                          () => GroupService.removeMember(group.id, member.userUuid),
                          t('groups.memberRemoved'),
                          true,
                        );
                        if (ok) await reload();
                      }}
                    />
                  ) : null}
                </View>
              }
            />
          );
        })}
      </View>

      {me ? (
        <Button
          label={confirmKey === 'leave' ? t('groups.leaveConfirm') : t('groups.leave')}
          variant={confirmKey === 'leave' ? 'danger' : 'subtle'}
          icon="logout"
          loading={busyKey === 'leave'}
          onPress={async () => {
            const ok = await run('leave', () => GroupService.removeMember(group.id, me.userUuid), t('groups.left'), true);
            if (ok) router.replace('/(tabs)/friends');
          }}
        />
      ) : null}

      <Sheet visible={inviteOpen} onClose={() => setInviteOpen(false)} title={t('groups.invite')}>
        {friends === null ? (
          <SkeletonList rows={3} />
        ) : friends.length === 0 ? (
          <EmptyState compact icon="group" title={t('groups.noFriendsToInvite')} />
        ) : (
          friends.map((friend) => {
            const name = friend.otherUsername ?? friend.otherUserUuid.slice(0, 8);
            const invited = invitedUuids.has(friend.otherUserUuid);
            const key = `invite:${friend.otherUserUuid}`;
            return (
              <ListRow
                key={friend.otherUserUuid}
                title={`@${name}`}
                leading={<Avatar uri={profilePictureUrl(name)} name={friend.otherUsername} />}
                chevron={false}
                trailing={
                  <Button
                    label={invited ? t('groups.invited') : t('groups.invite')}
                    size="small"
                    fullWidth={false}
                    variant={invited ? 'outline' : 'primary'}
                    disabled={invited}
                    loading={busyKey === key}
                    onPress={async () => {
                      const ok = await run(
                        key,
                        () => GroupService.invite(group.id, friend.otherUserUuid),
                        t('groups.inviteSent'),
                      );
                      if (ok) setInvitedUuids((prev) => new Set(prev).add(friend.otherUserUuid));
                    }}
                  />
                }
              />
            );
          })
        )}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  todayCard: {
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.two,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    width: '33.333%',
    aspectRatio: 9 / 14,
    padding: 1,
  },
  thumb: {
    flex: 1,
  },
  todayBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    borderRadius: 999,
    padding: 3,
  },
  memberTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
