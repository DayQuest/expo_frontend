import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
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

export function ProfileView({ username }: ProfileViewProps) {
  const { username: sessionUsername, isReady, isLoggedIn, isGuest, signOut, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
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
  const [toast, setToast] = useState<string | null>(null);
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

  const [blockStatus, setBlockStatus] = useState<BlockStatus>({
    blocked: false,
    blockedBy: false,
    hidden: false,
  });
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
    setBlockStatus({ blocked: false, blockedBy: false, hidden: false });
  }

  const load = useCallback(async () => {
    if (isSelf && isGuest) {
      setProfile(null);
      setUuid('');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const resolved = await UserService.resolveProfile({
        username: isSelf ? null : username,
        self: isSelf,
        guest: isReadOnlyVisitor,
      });
      if (!resolved) {
        setError(t('profile.notFound'));
        setProfile(null);
        return;
      }

      setProfile(resolved.profile);
      setUuid(resolved.uuid);
      setOwnVideos(resolved.uuid ? await UserService.fetchUserVideos(resolved.uuid) : null);

      const name = resolved.profile.username ?? username ?? '';
      const [allBadgesRes, userBadgesRes] = await Promise.all([
        BadgeService.getAllBadges(),
        resolved.uuid ? BadgeService.getUserBadges(resolved.uuid) : Promise.resolve([]),
      ]);
      if (allBadgesRes) setAllBadges(allBadgesRes);
      if (userBadgesRes) setEarnedBadges(userBadgesRes);

      if (isReadOnlyVisitor) {
        setFollowers(Number(resolved.profile.followers ?? 0));
        setStreak(0);
        setFollowed(false);
        setFriendStatus('NONE');
        setFriendshipItem(null);
        setBlockStatus({ blocked: false, blockedBy: false, hidden: false });
        return;
      }

      const [followerCount, streakValue, isFollowing, friendState, blockState] = await Promise.all([
        name ? UserService.countFollowers(name) : Promise.resolve(Number(resolved.profile.followers ?? 0)),
        resolved.uuid ? UserService.getStreak(resolved.uuid) : Promise.resolve(0),
        isSelf || !resolved.uuid ? Promise.resolve(false) : UserService.isFollowed(resolved.uuid),
        isSelf || !resolved.uuid
          ? Promise.resolve({ status: 'NONE' as FriendshipStatus, item: null })
          : FriendService.getStatus(resolved.uuid),
        isSelf || !resolved.uuid
          ? Promise.resolve({ blocked: false, blockedBy: false, hidden: false } as BlockStatus)
          : BlockService.getStatus(resolved.uuid),
      ]);
      setFollowers(followerCount);
      setStreak(streakValue);
      setFollowed(isFollowing);
      setFriendStatus(friendState.status);
      setFriendshipItem(friendState.item);
      setBlockStatus(blockState);
    } catch {
      setError(t('profile.loadError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isGuest, isReadOnlyVisitor, isSelf, t, username]);

  useEffect(() => {
    if (!isReady || (isSelf && isGuest)) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const resolved = await UserService.resolveProfile({
          username: isSelf ? null : username,
          self: isSelf,
          guest: isReadOnlyVisitor,
        });
        if (cancelled) return;
        if (!resolved) {
          setError(t('profile.notFound'));
          setProfile(null);
          return;
        }

        setProfile(resolved.profile);
        setUuid(resolved.uuid);

        const name = resolved.profile.username ?? username ?? '';
        const [allBadgesRes, userBadgesRes, userVideos] = await Promise.all([
          BadgeService.getAllBadges(),
          resolved.uuid ? BadgeService.getUserBadges(resolved.uuid) : Promise.resolve([]),
          resolved.uuid ? UserService.fetchUserVideos(resolved.uuid) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setOwnVideos(userVideos);
        if (allBadgesRes) setAllBadges(allBadgesRes);
        if (userBadgesRes) setEarnedBadges(userBadgesRes);

        if (isReadOnlyVisitor) {
          setFollowers(Number(resolved.profile.followers ?? 0));
          setStreak(0);
          setFollowed(false);
          setFriendStatus('NONE');
          setFriendshipItem(null);
          setBlockStatus({ blocked: false, blockedBy: false, hidden: false });
          return;
        }

        const [followerCount, streakValue, isFollowing, friendState, blockState] = await Promise.all([
          name ? UserService.countFollowers(name) : Promise.resolve(Number(resolved.profile.followers ?? 0)),
          resolved.uuid ? UserService.getStreak(resolved.uuid) : Promise.resolve(0),
          isSelf || !resolved.uuid ? Promise.resolve(false) : UserService.isFollowed(resolved.uuid),
          isSelf || !resolved.uuid
            ? Promise.resolve({ status: 'NONE' as FriendshipStatus, item: null })
            : FriendService.getStatus(resolved.uuid),
          isSelf || !resolved.uuid
            ? Promise.resolve({ blocked: false, blockedBy: false, hidden: false } as BlockStatus)
            : BlockService.getStatus(resolved.uuid),
        ]);
        if (cancelled) return;
        setFollowers(followerCount);
        setStreak(streakValue);
        setFollowed(isFollowing);
        setFriendStatus(friendState.status);
        setFriendshipItem(friendState.item);
        setBlockStatus(blockState);
      } catch {
        if (!cancelled) setError(t('profile.loadError'));
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isGuest, isReady, isReadOnlyVisitor, isSelf, t, username]);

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
    setFollowBusy(true);
    try {
      const ok = followed ? await UserService.unfollow(uuid) : await UserService.follow(uuid);
      if (!ok) {
        setToast(t('profile.followFailed'));
        return;
      }
      setFollowed(!followed);
      setFollowers((n) => Math.max(0, n + (followed ? -1 : 1)));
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
          setToast(t('profile.friendActionError'));
          return;
        }
        setFriendStatus('ACCEPTED');
        setToast(t('friends.acceptSuccess'));
        return;
      }

      if (friendStatus === 'NONE' || friendStatus === 'DECLINED') {
        const res = await FriendService.sendRequest(uuid);
        if (!res) {
          setToast(t('profile.friendActionError'));
          return;
        }
        setFriendStatus(res.status);
        setFriendshipItem(res);
        setToast(t('friends.requestSent'));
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
        setToast(t('profile.reportSuccess'));
      } else {
        setToast(t('profile.reportError'));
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
        setToast(t('profile.blockError'));
        return;
      }
      setBlockConfirmOpen(false);
      setBlockStatus({ blocked: true, blockedBy: false, hidden: true });
      setFollowed(false);
      setFriendStatus('NONE');
      setFriendshipItem(null);
      setToast(t('profile.blockSuccess'));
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
        setToast(t('profile.unblockError'));
        return;
      }
      setBlockStatus({ blocked: false, blockedBy: false, hidden: false });
      setToast(t('profile.unblockSuccess'));
    } finally {
      setBlockBusy(false);
    }
  };

  if (isSelf && isGuest) {
    return (
      <View style={[styles.guestContainer, { backgroundColor: palette.base }]}>
        <View style={[styles.guestCard, { backgroundColor: palette.prim }]}>
          <AppText variant="largeHeader">{t('guest.profileTitle')}</AppText>
          <AppText variant="normalBody" tone="body">
            {t('guest.profileBody')}
          </AppText>
          <Button
            label={t('auth.logIn')}
            variant="primary"
            onPress={() => router.push('/(auth)/login')}
          />
          <Button
            label={t('auth.register')}
            variant="outline"
            onPress={() => router.push('/(auth)/register')}
          />
          <Button
            label={t('profile.settings')}
            variant="subtle"
            size="medium"
            onPress={() => router.push('/settings')}
          />
        </View>
      </View>
    );
  }

  if (loading && !profile) {
    return (
      <View style={[styles.center, { backgroundColor: palette.base }]}>
        <ActivityIndicator color={palette.header} />
      </View>
    );
  }

  if (error && !profile) {
    return (
      <View style={[styles.center, { backgroundColor: palette.base }]}>
        {!isSelf ? (
          <Button
            label={t('common.back')}
            variant="subtle"
            size="small"
            fullWidth={false}
            onPress={goBackSafely}
          />
        ) : null}
        <AppText variant="normalBody" tone="body">
          {error}
        </AppText>
        <Button label={t('common.retry')} size="medium" fullWidth={false} onPress={load} />
      </View>
    );
  }

  return (
    <FlatList
      data={videos}
      keyExtractor={(item, index) => item.uuid || `v-${index}`}
      numColumns={3}
      contentContainerStyle={[styles.list, { backgroundColor: palette.base }]}
      style={{ backgroundColor: palette.base }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={palette.header}
          colors={[palette.header]}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          {!isSelf ? (
            <Button
              label={t('common.back')}
              variant="subtle"
              size="small"
              fullWidth={false}
              onPress={goBackSafely}
            />
          ) : null}

          <View style={styles.identity}>
            {isSelf ? (
              <Pressable
                onPress={() => router.push('/edit-profile' as unknown as Href)}
                style={styles.avatarWrap}>
                <Image
                  source={{ uri: avatar }}
                  style={[styles.avatar, { backgroundColor: palette.scnd }]}
                  contentFit="cover"
                  recyclingKey={`${displayName}-${avatarVersion ?? 0}`}
                />
                <View style={[styles.avatarEditBadge, { backgroundColor: palette.prim, borderColor: palette.border }]}>
                  <MaterialIcons name="edit" size={14} color={palette.header} />
                </View>
              </Pressable>
            ) : (
              <Image
                source={{ uri: avatar }}
                style={[styles.avatar, { backgroundColor: palette.scnd }]}
                contentFit="cover"
                recyclingKey={`${displayName}-${avatarVersion ?? 0}`}
              />
            )}
            <View style={styles.identityText}>
              <AppText variant="largeHeader">@{displayName}</AppText>
              {isSelf || uuid ? (
                <Pressable
                  style={[styles.streakChip, { backgroundColor: palette.prim }]}
                  onPress={() =>
                    router.push({
                      pathname: '/streak',
                      params: { uuid, username: displayName },
                    } as unknown as Href)
                  }>
                  <MaterialIcons name="local-fire-department" size={16} color={palette.header} />
                  <AppText variant="smallBody">
                    {t('profile.streakButton', { count: streak })}
                  </AppText>
                </Pressable>
              ) : null}
              {(earnedBadgeList.length > 0 || allBadges.length > 0) ? (
                <View style={styles.badges}>
                  {earnedBadgeList.slice(0, 6).map((badge) => (
                    <Pressable
                      key={badge.id}
                      onPress={() => {
                        setSelectedBadge(badge);
                        setBadgeModalOpen(true);
                      }}>
                      <BadgeAvatar badge={badge} size={28} />
                    </Pressable>
                  ))}
                  <Pressable
                    style={[styles.badgeMorePill, { backgroundColor: palette.prim }]}
                    onPress={() => {
                      setSelectedBadge(earnedBadgeList[0] ?? allBadges[0] ?? null);
                      setBadgeModalOpen(true);
                    }}>
                    <AppText variant="smallBody" tone="body">
                      {t('badges.viewAll')}
                    </AppText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </View>

          <View style={[styles.stats, { backgroundColor: palette.prim }]}>
            <Stat
              label={t('profile.followers')}
              value={followers}
              onPress={() => openFollows('followers')}
            />
            <Stat label={t('profile.videos')} value={videos.length} />
            <Stat label={t('profile.votes')} value={votes} />
          </View>
          {uuid ? (
            <Pressable onPress={() => openFollows('following')}>
              <AppText variant="smallBody" tone="body">
                {t('profile.viewFollowing')}
              </AppText>
            </Pressable>
          ) : null}

          {toast ? (
            <AppText variant="smallBody" tone="success">
              {toast}
            </AppText>
          ) : null}

          {!isSelf && blockStatus.blockedBy ? (
            <View style={[styles.blockNotice, { backgroundColor: palette.scnd }]}>
              <MaterialIcons name="block" size={18} color={palette.header} />
              <AppText variant="smallBody" tone="body" style={styles.blockNoticeText}>
                {t('profile.blockedByBanner', { username: displayName })}
              </AppText>
            </View>
          ) : null}

          {!isSelf && blockStatus.blocked ? (
            <View style={[styles.blockNotice, { backgroundColor: palette.scnd }]}>
              <MaterialIcons name="block" size={18} color={palette.header} />
              <AppText variant="smallBody" tone="body" style={styles.blockNoticeText}>
                {t('profile.blockedBanner', { username: displayName })}
              </AppText>
            </View>
          ) : null}

          <View style={styles.actions}>
            {isSelf ? (
              <>
                <View style={styles.actionRow}>
                  <Button
                    label={t('profile.editProfile')}
                    variant="primary"
                    size="medium"
                    style={styles.actionRowBtn}
                    onPress={() => router.push('/edit-profile' as unknown as Href)}
                  />
                  <Button
                    label={t('profile.friends')}
                    variant="outline"
                    size="medium"
                    style={styles.actionRowBtn}
                    onPress={() => router.push('/friends' as unknown as Href)}
                  />
                </View>
                <Button
                  label={t('profile.settings')}
                  variant="outline"
                  size="medium"
                  onPress={() => router.push('/settings')}
                />
                <Button label={t('profile.logOut')} variant="subtle" size="medium" onPress={onLogout} />
              </>
            ) : blockStatus.blockedBy ? null : blockStatus.blocked ? (
              <Button
                label={t('profile.unblockUser')}
                variant="outline"
                size="medium"
                loading={blockBusy}
                onPress={onUnblockUser}
              />
            ) : (
              <>
                <View style={styles.actionRow}>
                  <Button
                    label={followed ? t('profile.following') : t('profile.follow')}
                    variant={followed ? 'outline' : 'primary'}
                    size="medium"
                    loading={followBusy}
                    style={styles.actionRowBtn}
                    onPress={onFollowToggle}
                  />
                  <Button
                    label={
                      friendStatus === 'ACCEPTED'
                        ? t('profile.friendsBadge')
                        : friendStatus === 'PENDING'
                          ? friendshipItem && friendshipItem.friendUuid !== uuid
                            ? t('profile.acceptFriend')
                            : t('profile.friendPending')
                          : t('profile.addFriend')
                    }
                    variant={friendStatus === 'ACCEPTED' || friendStatus === 'PENDING' ? 'outline' : 'subtle'}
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
                <View style={styles.actionRow}>
                  <Button
                    label={t('profile.reportUser')}
                    variant="danger"
                    size="medium"
                    style={styles.actionRowBtn}
                    onPress={() => {
                      if (!requireAuth(t('guest.reasonReportUser'))) return;
                      setReportOpen(true);
                    }}
                  />
                  <Button
                    label={t('profile.blockUser')}
                    variant="subtle"
                    size="medium"
                    loading={blockBusy}
                    style={styles.actionRowBtn}
                    onPress={() => {
                      if (!requireAuth(t('guest.reasonReportUser'))) return;
                      setBlockConfirmOpen(true);
                    }}
                  />
                </View>
              </>
            )}
          </View>

          <AppText variant="mediumHeader" style={styles.gridTitle}>
            {t('profile.videosTitle')}
          </AppText>
        </View>
      }
      ListEmptyComponent={
        <AppText variant="normalBody" tone="body" style={styles.empty}>
          {t('profile.noVideos')}
        </AppText>
      }
      renderItem={({ item }) => <VideoTile video={item} />}
      ListFooterComponent={
        <>
          <Modal
            visible={badgeModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setBadgeModalOpen(false)}>
            <Pressable
              style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
              onPress={() => setBadgeModalOpen(false)}>
              <Pressable
                style={[styles.sheet, styles.badgeSheet, { backgroundColor: palette.prim }]}
                onPress={(e) => e.stopPropagation()}>
                <AppText variant="mediumHeader">{t('badges.sectionTitle')}</AppText>
                <AppText variant="smallBody" tone="body">
                  {t('badges.countSummary', {
                    earned: earnedBadgeList.length,
                    total: earnedBadgeList.length + lockedBadgeList.length,
                  })}
                </AppText>

                {selectedBadge ? (
                  <View style={[styles.selectedBadgeCard, { backgroundColor: palette.scnd }]}>
                    <BadgeAvatar badge={selectedBadge} size={44} />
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
                  </View>
                ) : null}

                <ScrollView style={styles.badgeScroll} contentContainerStyle={styles.badgeScrollInner}>
                  <AppText variant="smallBody" tone="body">
                    {t('badges.earnedSection')}
                  </AppText>
                  {earnedBadgeList.length === 0 ? (
                    <AppText variant="smallBody" tone="body">
                      {t('badges.noneEarned')}
                    </AppText>
                  ) : (
                    earnedBadgeList.map((badge) => (
                      <Pressable
                        key={`earned-${badge.id}`}
                        style={[styles.badgeRow, { backgroundColor: palette.scnd }]}
                        onPress={() => setSelectedBadge(badge)}>
                        <BadgeAvatar badge={badge} size={32} />
                        <View style={styles.selectedBadgeText}>
                          <AppText variant="normalBody">{badge.name}</AppText>
                          {badge.description ? (
                            <AppText variant="smallBody" tone="body" numberOfLines={2}>
                              {badge.description}
                            </AppText>
                          ) : null}
                        </View>
                      </Pressable>
                    ))
                  )}

                  {lockedBadgeList.length > 0 ? (
                    <>
                      <AppText variant="smallBody" tone="body" style={styles.lockedHeader}>
                        {t('badges.lockedSection')}
                      </AppText>
                      {lockedBadgeList.map((badge) => (
                        <Pressable
                          key={`locked-${badge.id}`}
                          style={[styles.badgeRow, styles.lockedRow, { backgroundColor: palette.scnd }]}
                          onPress={() => setSelectedBadge(badge)}>
                          <BadgeAvatar badge={badge} size={32} locked />
                          <View style={styles.selectedBadgeText}>
                            <AppText variant="normalBody" tone="body">
                              {badge.name}
                            </AppText>
                            {badge.description ? (
                              <AppText variant="smallBody" tone="body" numberOfLines={2}>
                                {badge.description}
                              </AppText>
                            ) : null}
                          </View>
                        </Pressable>
                      ))}
                    </>
                  ) : null}
                </ScrollView>

                <Button
                  label={t('common.close')}
                  variant="subtle"
                  size="medium"
                  onPress={() => setBadgeModalOpen(false)}
                />
              </Pressable>
            </Pressable>
          </Modal>

          <Modal
            visible={reportOpen}
            transparent
            animationType="fade"
            onRequestClose={() => !reportBusy && setReportOpen(false)}>
            <Pressable
              style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
              onPress={() => !reportBusy && setReportOpen(false)}>
              <Pressable
                style={[styles.sheet, { backgroundColor: palette.prim }]}
                onPress={(e) => e.stopPropagation()}>
                <AppText variant="mediumHeader">
                  {t('profile.reportTitle', { username: displayName })}
                </AppText>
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
                  onPress={onReportUser}
                />
                <Button
                  label={t('common.cancel')}
                  variant="subtle"
                  size="medium"
                  disabled={reportBusy}
                  onPress={() => setReportOpen(false)}
                />
              </Pressable>
            </Pressable>
          </Modal>

          <Modal
            visible={blockConfirmOpen}
            transparent
            animationType="fade"
            onRequestClose={() => !blockBusy && setBlockConfirmOpen(false)}>
            <Pressable
              style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
              onPress={() => !blockBusy && setBlockConfirmOpen(false)}>
              <Pressable
                style={[styles.sheet, { backgroundColor: palette.prim }]}
                onPress={(e) => e.stopPropagation()}>
                <AppText variant="mediumHeader">
                  {t('profile.blockConfirmTitle', { username: displayName })}
                </AppText>
                <AppText variant="normalBody" tone="body">
                  {t('profile.blockConfirmBody')}
                </AppText>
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
              </Pressable>
            </Pressable>
          </Modal>
        </>
      }
    />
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
      onError={() => setFailed(true)}
    />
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
      <Pressable style={styles.stat} onPress={onPress}>
        {content}
      </Pressable>
    );
  }
  return <View style={styles.stat}>{content}</View>;
}

function VideoTile({ video }: { video: FeedVideo }) {
  const { palette } = useTheme();

  return (
    <Pressable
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
        recyclingKey={video.uuid}
      />
      <View style={styles.tileMeta}>
        <MaterialIcons name="thumb-up" size={12} color="#FFFFFF" />
        <AppText variant="smallBody" style={styles.tileMetaText}>
          {video.upvotes}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  guestContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  guestCard: {
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  list: {
    paddingBottom: Spacing.six,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  identity: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'center',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarEditBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: {
    flex: 1,
    gap: Spacing.one,
  },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
  },
  badges: {
    flexDirection: 'row',
    gap: Spacing.one,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  badgeMorePill: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
  },
  badgeFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderRadius: Radius.card,
    paddingVertical: Spacing.three,
  },
  stat: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  actions: {
    gap: Spacing.two,
  },
  blockNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.field,
    padding: Spacing.three,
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
  badgeSheet: {
    maxHeight: '80%',
  },
  selectedBadgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  selectedBadgeText: {
    flex: 1,
    gap: Spacing.half,
  },
  badgeScroll: {
    maxHeight: 280,
  },
  badgeScrollInner: {
    gap: Spacing.two,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.field,
    padding: Spacing.two,
  },
  lockedHeader: {
    marginTop: Spacing.two,
  },
  lockedRow: {
    opacity: 0.72,
  },
  gridTitle: {
    marginTop: Spacing.two,
  },
  empty: {
    textAlign: 'center',
    padding: Spacing.four,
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
  },
  tileMetaText: {
    color: '#FFFFFF',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
