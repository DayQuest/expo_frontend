import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl, WebRefreshButton } from '@/components/ui/refresh';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { IconButton, Touchable } from '@/components/ui/touchable';
import { IconSize, MinTouch, Radius, Spacing, VideoOverlay } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { badgeAssetUrl, BadgeService, type BadgeItem } from '@/lib/api/badge-service';
import { BlockService, type BlockStatus } from '@/lib/api/block-service';
import {
  FriendService,
  type FriendshipItem,
  type FriendshipStatus,
} from '@/lib/api/friend-service';
import {
  profilePictureUrl,
  useAvatarVersion,
  UserService,
  type UserProfile,
} from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { FeedVideo } from '@/lib/models/video';

type ProfileViewProps = {
  /** When set, show that user's public profile. Otherwise show the signed-in user. */
  username?: string;
};

const NOT_BLOCKED: BlockStatus = { blocked: false, blockedBy: false, hidden: false };

type ProfileBundle =
  | { kind: 'notFound' }
  | {
      kind: 'ok';
      profile: UserProfile;
      uuid: string;
      videos: FeedVideo[] | null;
      allBadges: BadgeItem[] | null;
      userBadges: BadgeItem[] | null;
      followers: number;
      streak: number;
      followed: boolean;
      friendStatus: FriendshipStatus;
      friendshipItem: FriendshipItem | null;
      blockStatus: BlockStatus;
    };

/** Everything the profile screen shows, fetched in two parallel waves. */
async function fetchProfileBundle(opts: {
  username?: string;
  isSelf: boolean;
  readOnly: boolean;
}): Promise<ProfileBundle> {
  const { username, isSelf, readOnly } = opts;
  const resolved = await UserService.resolveProfile({
    username: isSelf ? null : username,
    self: isSelf,
    guest: readOnly,
  });
  if (!resolved) return { kind: 'notFound' };

  const name = resolved.profile.username ?? username ?? '';
  const [allBadges, userBadges, videos] = await Promise.all([
    BadgeService.getAllBadges(),
    resolved.uuid ? BadgeService.getUserBadges(resolved.uuid) : Promise.resolve([]),
    resolved.uuid ? UserService.fetchUserVideos(resolved.uuid) : Promise.resolve(null),
  ]);

  const base = {
    kind: 'ok' as const,
    profile: resolved.profile,
    uuid: resolved.uuid,
    videos,
    allBadges,
    userBadges,
  };

  if (readOnly) {
    return {
      ...base,
      followers: Number(resolved.profile.followers ?? 0),
      streak: 0,
      followed: false,
      friendStatus: 'NONE',
      friendshipItem: null,
      blockStatus: NOT_BLOCKED,
    };
  }

  const other = !isSelf && Boolean(resolved.uuid);
  const [followers, streak, followed, friendState, blockStatus] = await Promise.all([
    name ? UserService.countFollowers(name) : Promise.resolve(Number(resolved.profile.followers ?? 0)),
    resolved.uuid ? UserService.getStreak(resolved.uuid) : Promise.resolve(0),
    other ? UserService.isFollowed(resolved.uuid) : Promise.resolve(false),
    other
      ? FriendService.getStatus(resolved.uuid)
      : Promise.resolve({ status: 'NONE' as FriendshipStatus, item: null }),
    other ? BlockService.getStatus(resolved.uuid) : Promise.resolve(NOT_BLOCKED),
  ]);

  return {
    ...base,
    followers,
    streak,
    followed,
    friendStatus: friendState.status,
    friendshipItem: friendState.item,
    blockStatus,
  };
}

export function ProfileView({ username }: ProfileViewProps) {
  const { username: sessionUsername, isReady, isLoggedIn, isGuest, signOut, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
  const toast = useToast();
  const isSelf = !username || username === sessionUsername;
  const isReadOnlyVisitor = !isLoggedIn;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [uuid, setUuid] = useState('');
  const [followers, setFollowers] = useState(0);
  const [streak, setStreak] = useState(0);
  const [followed, setFollowed] = useState(false);
  const [loading, setLoading] = useState(!(isSelf && isGuest));
  const [refreshing, setRefreshing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [allBadges, setAllBadges] = useState<BadgeItem[]>([]);
  const [earnedBadges, setEarnedBadges] = useState<BadgeItem[]>([]);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);

  const [friendStatus, setFriendStatus] = useState<FriendshipStatus>('NONE');
  const [friendshipItem, setFriendshipItem] = useState<FriendshipItem | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);

  const [blockStatus, setBlockStatus] = useState<BlockStatus>(NOT_BLOCKED);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);

  // Videos come from video-service; the profile payload is only a fallback.
  const [ownVideos, setOwnVideos] = useState<FeedVideo[] | null>(null);
  const videos = useMemo(
    () => (blockStatus.hidden ? [] : (ownVideos ?? UserService.videosFromProfile(profile))),
    [blockStatus.hidden, ownVideos, profile],
  );
  const votes = useMemo(() => {
    return videos.reduce((sum, v) => sum + (v.upvotes - v.downvotes), 0);
  }, [videos]);

  const loadKey = `${isSelf}:${isGuest}:${username ?? ''}`;
  const [activeLoadKey, setActiveLoadKey] = useState(loadKey);
  if (loadKey !== activeLoadKey) {
    setActiveLoadKey(loadKey);
    setOwnVideos(null);
    setLoading(!(isSelf && isGuest));
    setError(null);
    setBlockStatus(NOT_BLOCKED);
  }

  const applyBundle = useCallback(
    (bundle: ProfileBundle) => {
      if (bundle.kind === 'notFound') {
        setError(t('profile.notFound'));
        setProfile(null);
        return;
      }
      setError(null);
      setProfile(bundle.profile);
      setUuid(bundle.uuid);
      setOwnVideos(bundle.videos);
      if (bundle.allBadges) setAllBadges(bundle.allBadges);
      if (bundle.userBadges) setEarnedBadges(bundle.userBadges);
      setFollowers(bundle.followers);
      setStreak(bundle.streak);
      setFollowed(bundle.followed);
      setFriendStatus(bundle.friendStatus);
      setFriendshipItem(bundle.friendshipItem);
      setBlockStatus(bundle.blockStatus);
    },
    [t],
  );

  /** retry: full loading state; refresh: pull/refresh indicator only. */
  const reload = useCallback(
    async (mode: 'retry' | 'refresh') => {
      if (isSelf && isGuest) return;
      if (mode === 'retry') {
        setLoading(true);
        setError(null);
      } else {
        setRefreshing(true);
      }
      try {
        applyBundle(await fetchProfileBundle({ username, isSelf, readOnly: isReadOnlyVisitor }));
      } catch {
        if (mode === 'refresh' && profile) toast.error(t('profile.loadError'));
        else setError(t('profile.loadError'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyBundle, isGuest, isReadOnlyVisitor, isSelf, profile, t, toast, username],
  );

  useEffect(() => {
    if (!isReady || (isSelf && isGuest)) return;
    let cancelled = false;
    (async () => {
      try {
        const bundle = await fetchProfileBundle({ username, isSelf, readOnly: isReadOnlyVisitor });
        if (!cancelled) applyBundle(bundle);
      } catch {
        if (!cancelled) setError(t('profile.loadError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyBundle, isGuest, isReady, isReadOnlyVisitor, isSelf, t, username]);

  const refreshControl = useRefreshControl(refreshing, () => reload('refresh'));

  const goBackSafely = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace((isLoggedIn || isGuest ? '/(tabs)' : '/(auth)/welcome') as Href);
  }, [isGuest, isLoggedIn]);

  const onFollowToggle = async () => {
    if (!requireAuth(t('guest.reasonFollow'))) return;
    if (!uuid || followBusy || isSelf) return;
    const next = !followed;
    // Optimistic, rolled back on failure.
    setFollowed(next);
    setFollowers((n) => Math.max(0, n + (next ? 1 : -1)));
    setFollowBusy(true);
    try {
      const ok = next ? await UserService.follow(uuid) : await UserService.unfollow(uuid);
      if (!ok) {
        setFollowed(!next);
        setFollowers((n) => Math.max(0, n + (next ? -1 : 1)));
        toast.error(t('profile.followFailed'));
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const displayName = profile?.username ?? username ?? sessionUsername ?? t('follows.defaultUser');
  const avatarVersion = useAvatarVersion(displayName);
  const avatar = profilePictureUrl(displayName, avatarVersion);

  const earnedBadgeList = useMemo(() => {
    const byId = new Map<string, BadgeItem>();
    for (const b of earnedBadges) {
      byId.set(b.id, b);
    }
    const profileBadgeIds = Array.isArray(profile?.badges) ? profile!.badges! : [];
    for (const rawId of profileBadgeIds) {
      const id = String(rawId);
      if (!byId.has(id)) {
        const matched = allBadges.find((b) => b.id === id);
        byId.set(id, matched ?? { id, name: id.slice(0, 8) });
      }
    }
    return [...byId.values()];
  }, [allBadges, earnedBadges, profile]);

  const earnedIdSet = useMemo(
    () => new Set(earnedBadgeList.map((b) => b.id)),
    [earnedBadgeList],
  );

  const lockedBadgeList = useMemo(
    () => allBadges.filter((b) => !earnedIdSet.has(b.id)),
    [allBadges, earnedIdSet],
  );

  const onFriendAction = async () => {
    if (!requireAuth(t('guest.reasonFriends'))) return;
    if (!uuid || friendBusy || isSelf) return;
    setFriendBusy(true);
    try {
      if (friendStatus === 'PENDING' && friendshipItem?.id && friendshipItem.friendUuid !== uuid) {
        const ok = await FriendService.acceptRequest(friendshipItem.id);
        if (!ok) {
          toast.error(t('profile.friendActionError'));
          return;
        }
        setFriendStatus('ACCEPTED');
        toast.success(t('friends.acceptSuccess'));
        return;
      }

      if (friendStatus === 'NONE' || friendStatus === 'DECLINED') {
        const res = await FriendService.sendRequest(uuid);
        if (!res) {
          toast.error(t('profile.friendActionError'));
          return;
        }
        setFriendStatus(res.status);
        setFriendshipItem(res);
        toast.success(t('friends.requestSent'));
      }
    } finally {
      setFriendBusy(false);
    }
  };

  const onLogout = async () => {
    await signOut();
    router.replace('/(auth)/welcome');
  };

  const openFollows = (tab: 'followers' | 'following') => {
    if (!uuid) {
      if (isGuest) requireAuth(t('guest.reasonFollow'));
      return;
    }
    router.push({
      pathname: '/follows',
      params: {
        uuid,
        username: displayName,
        tab,
      },
    });
  };

  const onReportUser = async () => {
    if (!requireAuth(t('guest.reasonReportUser'))) return;
    if (!uuid || !reportReason.trim()) return;
    setReportBusy(true);
    try {
      const ok = await UserService.reportUser(uuid, reportReason.trim());
      if (ok) {
        setReportOpen(false);
        setReportReason('');
        toast.success(t('profile.reportSuccess'));
      } else {
        toast.error(t('profile.reportError'));
      }
    } finally {
      setReportBusy(false);
    }
  };

  const onBlockUser = async () => {
    if (!requireAuth(t('guest.reasonReportUser'))) return;
    if (!uuid || blockBusy) return;
    setBlockBusy(true);
    try {
      const ok = await BlockService.block(uuid);
      if (!ok) {
        toast.error(t('profile.blockError'));
        return;
      }
      setBlockConfirmOpen(false);
      setBlockStatus({ blocked: true, blockedBy: false, hidden: true });
      setFollowed(false);
      setFriendStatus('NONE');
      setFriendshipItem(null);
      toast.success(t('profile.blockSuccess'));
    } finally {
      setBlockBusy(false);
    }
  };

  const onUnblockUser = async () => {
    if (!uuid || blockBusy) return;
    setBlockBusy(true);
    try {
      const ok = await BlockService.unblock(uuid);
      if (!ok) {
        toast.error(t('profile.unblockError'));
        return;
      }
      setBlockStatus(NOT_BLOCKED);
      toast.success(t('profile.unblockSuccess'));
    } finally {
      setBlockBusy(false);
    }
  };

  const topBar = (
    <View style={styles.topBar}>
      {!isSelf ? (
        <IconButton
          icon="arrow-back"
          accessibilityLabel={t('common.back')}
          onPress={goBackSafely}
          style={styles.edgeLeft}
        />
      ) : (
        <View />
      )}
      <View style={styles.topBarRight}>
        <WebRefreshButton refreshing={refreshing} onRefresh={() => reload('refresh')} />
        {isSelf && !isGuest ? (
          <IconButton
            icon="settings"
            accessibilityLabel={t('profile.settings')}
            onPress={() => router.push('/settings')}
            style={styles.edgeRight}
          />
        ) : !isSelf && profile && !blockStatus.blockedBy ? (
          <IconButton
            icon="more-horiz"
            accessibilityLabel={t('quest.menuLabel')}
            onPress={() => {
              if (!requireAuth(t('guest.reasonReportUser'))) return;
              setMenuOpen(true);
            }}
            style={styles.edgeRight}
          />
        ) : null}
      </View>
    </View>
  );

  if (isSelf && isGuest) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: palette.base }]} edges={['top']}>
        <View style={styles.guestContainer}>
          <Card style={styles.guestCard}>
            <Avatar size="lg" name="?" style={styles.guestAvatar} />
            <AppText variant="largeHeader" style={styles.centerText}>
              {t('guest.profileTitle')}
            </AppText>
            <AppText variant="normalBody" tone="body" style={styles.centerText}>
              {t('guest.profileBody')}
            </AppText>
            <Button label={t('auth.logIn')} onPress={() => router.push('/(auth)/login')} />
            <Button
              label={t('auth.register')}
              variant="outline"
              onPress={() => router.push('/(auth)/register')}
            />
            <Button
              label={t('profile.settings')}
              icon="settings"
              variant="subtle"
              size="medium"
              onPress={() => router.push('/settings')}
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (loading && !profile) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: palette.base }]} edges={['top']}>
        <View style={styles.header}>
          {topBar}
          <View style={styles.identity}>
            <Skeleton width={84} height={84} radius={Radius.pill} />
            <View style={styles.identityText}>
              <Skeleton width="60%" height={24} />
              <Skeleton width={110} height={28} radius={Radius.pill} />
            </View>
          </View>
          <Skeleton height={76} radius={Radius.card} />
          <Skeleton height={44} radius={Radius.pill} />
        </View>
      </SafeAreaView>
    );
  }

  if (error && !profile) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: palette.base }]} edges={['top']}>
        <View style={styles.header}>{topBar}</View>
        {error === t('profile.notFound') ? (
          <EmptyState icon="person-off" title={error} />
        ) : (
          <ErrorState message={error} retrying={loading} onRetry={() => reload('retry')} />
        )}
      </SafeAreaView>
    );
  }

  const friendLabel =
    friendStatus === 'ACCEPTED'
      ? t('profile.friendsBadge')
      : friendStatus === 'PENDING'
        ? friendshipItem && friendshipItem.friendUuid !== uuid
          ? t('profile.acceptFriend')
          : t('profile.friendPending')
        : t('profile.addFriend');

  const renderActions = () => {
    if (isSelf) {
      return (
        <View style={styles.actionRow}>
          <Button
            label={t('profile.editProfile')}
            icon="edit"
            size="medium"
            style={styles.actionRowBtn}
            onPress={() => router.push('/edit-profile' as unknown as Href)}
          />
          <Button
            label={t('profile.friends')}
            icon="group"
            variant="outline"
            size="medium"
            style={styles.actionRowBtn}
            onPress={() => router.push('/friends' as unknown as Href)}
          />
        </View>
      );
    }
    if (blockStatus.blockedBy) return null;
    if (blockStatus.blocked) {
      return (
        <Button
          label={t('profile.unblockUser')}
          variant="outline"
          size="medium"
          loading={blockBusy}
          onPress={onUnblockUser}
        />
      );
    }
    return (
      <View style={styles.actionRow}>
        <Button
          label={followed ? t('profile.following') : t('profile.follow')}
          icon={followed ? 'check' : 'person-add-alt'}
          variant={followed ? 'outline' : 'primary'}
          size="medium"
          disabled={followBusy}
          style={styles.actionRowBtn}
          onPress={onFollowToggle}
        />
        <Button
          label={friendLabel}
          icon={friendStatus === 'ACCEPTED' ? 'group' : 'group-add'}
          variant="outline"
          size="medium"
          loading={friendBusy}
          disabled={
            friendStatus === 'ACCEPTED' ||
            (friendStatus === 'PENDING' && friendshipItem?.friendUuid === uuid)
          }
          style={styles.actionRowBtn}
          onPress={onFriendAction}
        />
      </View>
    );
  };

  const header = (
    <View style={styles.header}>
      {topBar}

      <View style={styles.identity}>
        {isSelf ? (
          <Touchable
            accessibilityLabel={t('profile.editProfile')}
            onPress={() => router.push('/edit-profile' as unknown as Href)}>
            <Avatar
              uri={avatar}
              name={displayName}
              size="xl"
              badge={
                <View
                  style={[
                    styles.avatarEditBadge,
                    { backgroundColor: palette.primaryButton, borderColor: palette.base },
                  ]}>
                  <MaterialIcons name="edit" size={14} color={palette.primaryButtonText} />
                </View>
              }
            />
          </Touchable>
        ) : (
          <Avatar uri={avatar} name={displayName} size="xl" />
        )}
        <View style={styles.identityText}>
          <AppText variant="largeHeader" numberOfLines={1}>
            @{displayName}
          </AppText>
          {isSelf || uuid ? (
            <Touchable
              accessibilityLabel={t('profile.streakButton', { count: streak })}
              onPress={() =>
                router.push({
                  pathname: '/streak',
                  params: { uuid, username: displayName },
                } as unknown as Href)
              }
              style={[styles.streakChip, { backgroundColor: palette.prim, borderColor: palette.border }]}>
              <MaterialIcons name="local-fire-department" size={IconSize.sm} color={palette.header} />
              <AppText variant="smallBody">{t('profile.streakButton', { count: streak })}</AppText>
            </Touchable>
          ) : null}
        </View>
      </View>

      {earnedBadgeList.length > 0 || allBadges.length > 0 ? (
        <Touchable
          accessibilityLabel={t('badges.viewAll')}
          onPress={() => {
            setSelectedBadge(earnedBadgeList[0] ?? allBadges[0] ?? null);
            setBadgeModalOpen(true);
          }}
          style={styles.badges}>
          {earnedBadgeList.slice(0, 6).map((badge) => (
            <BadgeAvatar key={badge.id} badge={badge} size={28} />
          ))}
          <AppText variant="smallBody" tone="body">
            {t('badges.viewAll')}
          </AppText>
          <MaterialIcons name="chevron-right" size={IconSize.sm} color={palette.body} />
        </Touchable>
      ) : null}

      <Card padding={0} style={styles.stats}>
        <Stat
          label={t('profile.followers')}
          value={followers}
          onPress={() => openFollows('followers')}
        />
        <View style={[styles.statDivider, { backgroundColor: palette.border }]} />
        <Stat label={t('profile.videos')} value={videos.length} />
        <View style={[styles.statDivider, { backgroundColor: palette.border }]} />
        <Stat label={t('profile.votes')} value={votes} />
      </Card>
      {uuid ? (
        <Touchable onPress={() => openFollows('following')} style={styles.linkRow}>
          <AppText variant="smallBody" tone="body">
            {t('profile.viewFollowing')}
          </AppText>
          <MaterialIcons name="chevron-right" size={IconSize.sm} color={palette.body} />
        </Touchable>
      ) : null}

      {!isSelf && (blockStatus.blockedBy || blockStatus.blocked) ? (
        <Card padding={Spacing.three} style={styles.blockNotice}>
          <MaterialIcons name="block" size={IconSize.md} color={palette.header} />
          <AppText variant="smallBody" tone="body" style={styles.blockNoticeText}>
            {blockStatus.blockedBy
              ? t('profile.blockedByBanner', { username: displayName })
              : t('profile.blockedBanner', { username: displayName })}
          </AppText>
        </Card>
      ) : null}

      {renderActions()}

      <AppText variant="mediumHeader" style={styles.gridTitle}>
        {t('profile.videosTitle')}
      </AppText>
    </View>
  );

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: palette.base }]} edges={['top']}>
      <FlatList
        data={videos}
        keyExtractor={(item, index) => item.uuid || `v-${index}`}
        numColumns={3}
        contentContainerStyle={styles.list}
        refreshControl={refreshControl}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            compact
            icon="videocam-off"
            title={t('profile.noVideos')}
            action={
              isSelf
                ? { label: t('quest.startQuest'), onPress: () => router.push('/(tabs)') }
                : undefined
            }
          />
        }
        renderItem={({ item }) => <VideoTile video={item} />}
        ListFooterComponent={
          isSelf ? (
            <Button
              label={t('profile.logOut')}
              icon="logout"
              variant="subtle"
              size="medium"
              onPress={onLogout}
              style={styles.logout}
            />
          ) : null
        }
      />

      <Sheet
        visible={badgeModalOpen}
        onClose={() => setBadgeModalOpen(false)}
        title={t('badges.sectionTitle')}
        description={t('badges.countSummary', {
          earned: earnedBadgeList.length,
          total: earnedBadgeList.length + lockedBadgeList.length,
        })}>
        {selectedBadge ? (
          <Card padding={Spacing.three} style={[styles.selectedBadgeCard, { backgroundColor: palette.scnd }]}>
            <BadgeAvatar badge={selectedBadge} size={56} locked={!earnedIdSet.has(selectedBadge.id)} />
            <View style={styles.selectedBadgeText}>
              <AppText variant="bigBody">{selectedBadge.name}</AppText>
              <AppText variant="smallBody" tone="body">
                {selectedBadge.description || t('badges.noDescription')}
              </AppText>
              <AppText
                variant="smallBody"
                tone={earnedIdSet.has(selectedBadge.id) ? 'success' : 'body'}>
                {earnedIdSet.has(selectedBadge.id)
                  ? t('badges.earnedStatus')
                  : t('badges.lockedStatus')}
              </AppText>
            </View>
          </Card>
        ) : null}

        <AppText variant="smallBody" tone="body">
          {t('badges.earnedSection')}
        </AppText>
        {earnedBadgeList.length === 0 ? (
          <AppText variant="smallBody" tone="body">
            {t('badges.noneEarned')}
          </AppText>
        ) : (
          <View style={styles.badgeGrid}>
            {earnedBadgeList.map((badge) => (
              <BadgeCell
                key={`earned-${badge.id}`}
                badge={badge}
                selected={selectedBadge?.id === badge.id}
                onPress={() => setSelectedBadge(badge)}
              />
            ))}
          </View>
        )}

        {lockedBadgeList.length > 0 ? (
          <>
            <AppText variant="smallBody" tone="body">
              {t('badges.lockedSection')}
            </AppText>
            <View style={styles.badgeGrid}>
              {lockedBadgeList.map((badge) => (
                <BadgeCell
                  key={`locked-${badge.id}`}
                  badge={badge}
                  locked
                  selected={selectedBadge?.id === badge.id}
                  onPress={() => setSelectedBadge(badge)}
                />
              ))}
            </View>
          </>
        ) : null}

        <Button
          label={t('common.close')}
          variant="subtle"
          size="medium"
          onPress={() => setBadgeModalOpen(false)}
        />
      </Sheet>

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={`@${displayName}`}>
        <ListRow
          title={t('profile.reportUser')}
          icon="flag"
          chevron={false}
          onPress={() => {
            setMenuOpen(false);
            setReportOpen(true);
          }}
        />
        {!blockStatus.blocked ? (
          <ListRow
            title={t('profile.blockUser')}
            icon="block"
            destructive
            chevron={false}
            onPress={() => {
              setMenuOpen(false);
              setBlockConfirmOpen(true);
            }}
          />
        ) : null}
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          onPress={() => setMenuOpen(false)}
        />
      </Sheet>

      <Sheet
        visible={reportOpen}
        onClose={() => !reportBusy && setReportOpen(false)}
        dismissible={!reportBusy}
        title={t('profile.reportTitle', { username: displayName })}>
        <TextField
          label={t('profile.reportReasonLabel')}
          value={reportReason}
          onChangeText={setReportReason}
          editable={!reportBusy}
          multiline
          style={styles.reportInput}
        />
        <Button
          label={t('profile.submitReport')}
          variant="danger"
          loading={reportBusy}
          disabled={!reportReason.trim()}
          onPress={onReportUser}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={reportBusy}
          onPress={() => setReportOpen(false)}
        />
      </Sheet>

      <Sheet
        visible={blockConfirmOpen}
        onClose={() => !blockBusy && setBlockConfirmOpen(false)}
        dismissible={!blockBusy}
        placement="center"
        title={t('profile.blockConfirmTitle', { username: displayName })}
        description={t('profile.blockConfirmBody')}>
        <Button
          label={t('profile.blockUser')}
          variant="danger"
          loading={blockBusy}
          onPress={onBlockUser}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={blockBusy}
          onPress={() => setBlockConfirmOpen(false)}
        />
      </Sheet>
    </SafeAreaView>
  );
}

function BadgeAvatar({
  badge,
  size,
  locked,
}: {
  badge: BadgeItem;
  size: number;
  locked?: boolean;
}) {
  const { palette } = useTheme();
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <View
        style={[
          styles.badgeFallback,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: palette.scnd,
            opacity: locked ? 0.45 : 1,
          },
        ]}>
        <MaterialIcons name="workspace-premium" size={Math.round(size * 0.62)} color={palette.header} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: badgeAssetUrl(badge) }}
      style={{ width: size, height: size, opacity: locked ? 0.45 : 1 }}
      contentFit="contain"
      accessibilityLabel={badge.name}
      onError={() => setFailed(true)}
    />
  );
}

function BadgeCell({
  badge,
  locked,
  selected,
  onPress,
}: {
  badge: BadgeItem;
  locked?: boolean;
  selected?: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Touchable
      accessibilityLabel={badge.name}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={0}
      style={[
        styles.badgeCell,
        {
          backgroundColor: selected ? palette.scnd : 'transparent',
          borderColor: selected ? palette.borderStrong : palette.border,
        },
      ]}>
      <BadgeAvatar badge={badge} size={40} locked={locked} />
      <AppText variant="smallBody" tone={locked ? 'body' : 'header'} numberOfLines={1}>
        {badge.name}
      </AppText>
    </Touchable>
  );
}

function Stat({
  label,
  value,
  onPress,
}: {
  label: string;
  value: number | string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <AppText variant="mediumHeader">{value}</AppText>
      <AppText variant="smallBody" tone="body">
        {label}
      </AppText>
    </>
  );
  if (onPress) {
    return (
      <Touchable
        feedback="highlight"
        accessibilityLabel={`${value} ${label}`}
        hitSlop={0}
        style={styles.stat}
        onPress={onPress}>
        {content}
      </Touchable>
    );
  }
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      {content}
    </View>
  );
}

function VideoTile({ video }: { video: FeedVideo }) {
  const { palette } = useTheme();

  return (
    <Touchable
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
        recyclingKey={video.uuid}
      />
      <View style={[styles.tileMeta, { backgroundColor: VideoOverlay.scrim }]}>
        <MaterialIcons name="thumb-up" size={12} color={VideoOverlay.text} />
        <AppText variant="smallBody" style={styles.tileMetaText}>
          {video.upvotes}
        </AppText>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  guestContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  guestCard: {
    gap: Spacing.three,
    padding: Spacing.four,
  },
  guestAvatar: {
    alignSelf: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  list: {
    flexGrow: 1,
    paddingBottom: Spacing.six,
  },
  header: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MinTouch,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  edgeLeft: {
    marginLeft: -Spacing.two,
  },
  edgeRight: {
    marginRight: -Spacing.two,
  },
  identity: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'center',
  },
  avatarEditBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: {
    flex: 1,
    gap: Spacing.two,
  },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    minHeight: 32,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badges: {
    flexDirection: 'row',
    gap: Spacing.one,
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: MinTouch - Spacing.two,
  },
  badgeFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 0,
    overflow: 'hidden',
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.three,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    marginVertical: Spacing.three,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: -Spacing.two,
  },
  blockNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  blockNoticeText: {
    flex: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  actionRowBtn: {
    flex: 1,
  },
  selectedBadgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  selectedBadgeText: {
    flex: 1,
    gap: Spacing.half,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  badgeCell: {
    width: 84,
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    borderRadius: Radius.field,
    borderWidth: StyleSheet.hairlineWidth,
  },
  gridTitle: {
    marginTop: Spacing.two,
  },
  tile: {
    flex: 1 / 3,
    aspectRatio: 9 / 14,
    padding: 1,
    maxWidth: '33.333%',
  },
  thumb: {
    flex: 1,
  },
  tileMeta: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two - Spacing.half,
    paddingVertical: Spacing.half,
    borderRadius: Radius.pill,
  },
  tileMetaText: {
    color: VideoOverlay.text,
  },
  logout: {
    marginTop: Spacing.five,
    marginHorizontal: Spacing.four,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
