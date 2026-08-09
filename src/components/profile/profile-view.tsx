import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import {
  BADGE_CDN,
  profilePictureUrl,
  UserService,
  type UserProfile,
} from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import type { FeedVideo } from '@/lib/models/video';

type ProfileViewProps = {
  /** When set, show that user's public profile. Otherwise show the signed-in user. */
  username?: string;
};

export function ProfileView({ username }: ProfileViewProps) {
  const { username: sessionUsername, signOut } = useAuth();
  const isSelf = !username || username === sessionUsername;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [uuid, setUuid] = useState('');
  const [followers, setFollowers] = useState(0);
  const [streak, setStreak] = useState(0);
  const [followed, setFollowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const videos = useMemo(() => UserService.videosFromProfile(profile), [profile]);
  const votes = useMemo(() => {
    return videos.reduce((sum, v) => sum + (v.upvotes - v.downvotes), 0);
  }, [videos]);

  const loadKey = `${isSelf}:${username ?? ''}`;
  const [activeLoadKey, setActiveLoadKey] = useState(loadKey);
  if (loadKey !== activeLoadKey) {
    setActiveLoadKey(loadKey);
    setLoading(true);
    setError(null);
  }

  const load = useCallback(async () => {
    try {
      const resolved = await UserService.resolveProfile({
        username: isSelf ? null : username,
        self: isSelf,
      });
      if (!resolved) {
        setError('Profile not found.');
        setProfile(null);
        return;
      }

      setProfile(resolved.profile);
      setUuid(resolved.uuid);

      const name = resolved.profile.username ?? username ?? '';
      const [followerCount, streakValue, isFollowing] = await Promise.all([
        name ? UserService.countFollowers(name) : Promise.resolve(0),
        isSelf ? UserService.getStreak(resolved.uuid) : Promise.resolve(0),
        isSelf ? Promise.resolve(false) : UserService.isFollowed(resolved.uuid),
      ]);
      setFollowers(followerCount);
      setStreak(streakValue);
      setFollowed(isFollowing);
    } catch {
      setError('Could not load profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isSelf, username]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resolved = await UserService.resolveProfile({
          username: isSelf ? null : username,
          self: isSelf,
        });
        if (cancelled) return;
        if (!resolved) {
          setError('Profile not found.');
          setProfile(null);
          return;
        }

        setProfile(resolved.profile);
        setUuid(resolved.uuid);

        const name = resolved.profile.username ?? username ?? '';
        const [followerCount, streakValue, isFollowing] = await Promise.all([
          name ? UserService.countFollowers(name) : Promise.resolve(0),
          isSelf ? UserService.getStreak(resolved.uuid) : Promise.resolve(0),
          isSelf ? Promise.resolve(false) : UserService.isFollowed(resolved.uuid),
        ]);
        if (cancelled) return;
        setFollowers(followerCount);
        setStreak(streakValue);
        setFollowed(isFollowing);
      } catch {
        if (!cancelled) setError('Could not load profile.');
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
  }, [isSelf, username]);

  const onFollowToggle = async () => {
    if (!uuid || followBusy || isSelf) return;
    setFollowBusy(true);
    try {
      const ok = followed ? await UserService.unfollow(uuid) : await UserService.follow(uuid);
      if (!ok) {
        setToast('Follow action failed.');
        return;
      }
      setFollowed(!followed);
      setFollowers((n) => Math.max(0, n + (followed ? -1 : 1)));
    } finally {
      setFollowBusy(false);
    }
  };

  const displayName = profile?.username ?? username ?? sessionUsername ?? 'User';
  const avatar = profilePictureUrl(displayName);
  const badges = Array.isArray(profile?.badges) ? profile!.badges! : [];

  const onLogout = async () => {
    await signOut();
    router.replace('/(auth)/welcome');
  };

  const openFollows = (tab: 'followers' | 'following') => {
    if (!uuid) return;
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
    if (!uuid || !reportReason.trim()) return;
    setReportBusy(true);
    try {
      const ok = await UserService.reportUser(uuid, reportReason.trim());
      if (ok) {
        setReportOpen(false);
        setReportReason('');
        setToast('User reported.');
      } else {
        setToast('Could not report user.');
      }
    } finally {
      setReportBusy(false);
    }
  };

  if (loading && !profile) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Palette.header} />
      </View>
    );
  }

  if (error && !profile) {
    return (
      <View style={styles.center}>
        <AppText variant="normalBody" tone="body">
          {error}
        </AppText>
        <Button label="Retry" size="medium" fullWidth={false} onPress={load} />
      </View>
    );
  }

  return (
    <FlatList
      data={videos}
      keyExtractor={(item, index) => item.uuid || `v-${index}`}
      numColumns={3}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={Palette.header}
          colors={[Palette.header]}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          {!isSelf ? (
            <Button
              label="Back"
              variant="subtle"
              size="small"
              fullWidth={false}
              onPress={() => router.back()}
            />
          ) : null}

          <View style={styles.identity}>
            <Image
              source={{ uri: avatar }}
              style={styles.avatar}
              contentFit="cover"
              recyclingKey={displayName}
            />
            <View style={styles.identityText}>
              <AppText variant="largeHeader">@{displayName}</AppText>
              {isSelf && streak > 0 ? (
                <AppText variant="smallBody" tone="body">
                  Streak {streak} days
                </AppText>
              ) : null}
              {badges.length > 0 ? (
                <View style={styles.badges}>
                  {badges.slice(0, 6).map((badge) => (
                    <Image
                      key={badge}
                      source={{ uri: `${BADGE_CDN}/${badge}.png` }}
                      style={styles.badge}
                      contentFit="contain"
                    />
                  ))}
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.stats}>
            <Stat
              label="Followers"
              value={followers}
              onPress={() => openFollows('followers')}
            />
            <Stat label="Videos" value={videos.length} />
            <Stat label="Votes" value={votes} />
          </View>
          <Pressable onPress={() => openFollows('following')}>
            <AppText variant="smallBody" tone="body">
              View following →
            </AppText>
          </Pressable>

          {toast ? (
            <AppText variant="smallBody" style={styles.toast}>
              {toast}
            </AppText>
          ) : null}

          <View style={styles.actions}>
            {isSelf ? (
              <>
                <Button
                  label="Settings"
                  variant="outline"
                  size="medium"
                  onPress={() => router.push('/settings')}
                />
                <Button label="Log out" variant="subtle" size="medium" onPress={onLogout} />
              </>
            ) : (
              <>
                <Button
                  label={followed ? 'Following' : 'Follow'}
                  variant={followed ? 'outline' : 'primary'}
                  size="medium"
                  loading={followBusy}
                  onPress={onFollowToggle}
                />
                <Button
                  label="Report user"
                  variant="danger"
                  size="medium"
                  onPress={() => setReportOpen(true)}
                />
              </>
            )}
          </View>

          <AppText variant="mediumHeader" style={styles.gridTitle}>
            Videos
          </AppText>
        </View>
      }
      ListEmptyComponent={
        <AppText variant="normalBody" tone="body" style={styles.empty}>
          No videos yet.
        </AppText>
      }
      renderItem={({ item }) => <VideoTile video={item} />}
      ListFooterComponent={
        <Modal
          visible={reportOpen}
          transparent
          animationType="fade"
          onRequestClose={() => !reportBusy && setReportOpen(false)}>
          <Pressable
            style={styles.backdrop}
            onPress={() => !reportBusy && setReportOpen(false)}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <AppText variant="mediumHeader">Report @{displayName}</AppText>
              <TextField
                label="Reason"
                value={reportReason}
                onChangeText={setReportReason}
                editable={!reportBusy}
                multiline
                style={styles.reportInput}
              />
              <Button
                label="Submit report"
                variant="danger"
                loading={reportBusy}
                onPress={onReportUser}
              />
              <Button
                label="Cancel"
                variant="subtle"
                size="medium"
                disabled={reportBusy}
                onPress={() => setReportOpen(false)}
              />
            </Pressable>
          </Pressable>
        </Modal>
      }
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
        style={styles.thumb}
        contentFit="cover"
        recyclingKey={video.uuid}
      />
      <View style={styles.tileMeta}>
        <MaterialIcons name="thumb-up" size={12} color={Palette.header} />
        <AppText variant="smallBody">{video.upvotes}</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: Palette.base,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  list: {
    backgroundColor: Palette.base,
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
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Palette.scnd,
  },
  identityText: {
    flex: 1,
    gap: Spacing.one,
  },
  badges: {
    flexDirection: 'row',
    gap: Spacing.one,
    flexWrap: 'wrap',
  },
  badge: {
    width: 24,
    height: 24,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: Palette.prim,
    borderRadius: Radius.card,
    paddingVertical: Spacing.three,
  },
  stat: {
    alignItems: 'center',
    gap: 2,
  },
  actions: {
    gap: Spacing.two,
  },
  toast: {
    color: '#81C784',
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
    backgroundColor: Palette.scnd,
  },
  tileMeta: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Palette.prim,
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
