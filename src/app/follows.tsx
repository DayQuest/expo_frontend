import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl, WebRefreshButton } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState, ErrorState, Skeleton, SkeletonList } from '@/components/ui/state-view';
import { useToast } from '@/components/ui/toast';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BlockService } from '@/lib/api/block-service';
import {
  profilePictureUrl,
  UserService,
  type FollowUserItem,
  type UserProfile,
} from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

type TabKey = 'followers' | 'following';
const PAGE_SIZE = 20;

/**
 * Followers / Following as a mobile list (not a table).
 * API returns FollowUserDTO items (or legacy UUID strings).
 */
export default function FollowsScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const { isGuest } = useAuth();
  const params = useLocalSearchParams<{
    uuid?: string;
    username?: string;
    tab?: string;
  }>();
  const uuid = firstParam(params.uuid);
  const username = firstParam(params.username);
  const initialTab: TabKey =
    firstParam(params.tab) === 'following' ? 'following' : 'followers';

  const [tab, setTab] = useState<TabKey>(initialTab);
  const [items, setItems] = useState<FollowUserItem[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selfUuid, setSelfUuid] = useState<string | null>(null);
  const [listTab, setListTab] = useState(tab);
  if (tab !== listTab) {
    setListTab(tab);
    setItems([]);
    setPage(0);
    setHasMore(true);
    setLoading(true);
    setFailed(false);
  }

  // Resolve "who am I" once for all rows instead of once per row.
  useEffect(() => {
    if (isGuest) return;
    let active = true;
    AuthService.getUserUUID().then((id) => {
      if (active) setSelfUuid(id ?? null);
    });
    return () => {
      active = false;
    };
  }, [isGuest]);

  const fetchPage = useCallback(
    async (nextTab: TabKey, nextPage: number) => {
      const [batch, hidden] = await Promise.all([
        nextTab === 'followers'
          ? UserService.listFollowers(uuid, nextPage, PAGE_SIZE)
          : UserService.listFollowing(uuid, nextPage, PAGE_SIZE),
        BlockService.getHiddenIds(),
      ]);
      if (batch === null) return null;
      return {
        visible: batch.filter((entry) => !hidden.has(entry.uuid)),
        hasMore: batch.length >= PAGE_SIZE,
      };
    },
    [uuid],
  );

  const reload = useCallback(
    async (mode: 'retry' | 'refresh') => {
      if (!uuid) return;
      if (mode === 'retry') setLoading(true);
      else setRefreshing(true);
      setFailed(false);
      try {
        const result = await fetchPage(tab, 0);
        if (result === null) {
          setFailed(true);
          return;
        }
        setItems(result.visible);
        setHasMore(result.hasMore);
        setPage(0);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchPage, tab, uuid],
  );

  const loadMore = async () => {
    if (!hasMore || loadingMore || loading || !uuid) return;
    setLoadingMore(true);
    try {
      const result = await fetchPage(tab, page + 1);
      if (result === null) return; // keep what we have; the next scroll retries
      setHasMore(result.hasMore);
      setPage(page + 1);
      setItems((prev) => {
        const seen = new Set(prev.map((entry) => entry.uuid));
        return [...prev, ...result.visible.filter((entry) => !seen.has(entry.uuid))];
      });
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!uuid) return; // renderBody shows "missing user" before checking loading
    let cancelled = false;
    (async () => {
      try {
        const result = await fetchPage(tab, 0);
        if (cancelled) return;
        if (result === null) {
          setFailed(true);
          return;
        }
        setHasMore(result.hasMore);
        setPage(0);
        setItems(result.visible);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchPage, tab, uuid]);

  const refreshControl = useRefreshControl(refreshing, () => reload('refresh'));

  const renderBody = () => {
    if (!uuid) {
      return <EmptyState icon="person-off" title={t('follows.missingUser')} />;
    }
    if (loading) return <SkeletonList rows={6} />;
    if (failed) {
      return (
        <ErrorState
          message={t('follows.loadError')}
          retrying={loading}
          onRetry={() => reload('retry')}
        />
      );
    }
    return (
      <FlatList
        data={items}
        keyExtractor={(item) => item.uuid}
        contentContainerStyle={styles.list}
        refreshControl={refreshControl}
        ListEmptyComponent={
          <EmptyState
            icon="people-outline"
            title={tab === 'followers' ? t('follows.noFollowers') : t('follows.noFollowing')}
          />
        }
        renderItem={({ item }) => <FollowRow item={item} selfUuid={selfUuid} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator color={palette.header} style={styles.footer} /> : null
        }
      />
    );
  };

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <ScreenHeader
        title={`@${username || t('follows.defaultUser')}`}
        right={<WebRefreshButton refreshing={refreshing} onRefresh={() => reload('refresh')} />}
      />
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'followers', label: t('follows.followersTab') },
          { key: 'following', label: t('follows.followingTab') },
        ]}
      />
      {renderBody()}
    </Screen>
  );
}

function FollowRow({ item, selfUuid }: { item: FollowUserItem; selfUuid: string | null }) {
  const userUuid = item.uuid;
  const { username: sessionUsername, isGuest, requireAuth } = useAuth();
  const { t } = useI18n();
  const toast = useToast();

  const [profile, setProfile] = useState<UserProfile | null>(
    item.username ? { uuid: item.uuid, username: item.username } : null,
  );
  // null = not known yet; render a placeholder instead of a guessed "Follow".
  const [followed, setFollowed] = useState<boolean | null>(isGuest ? false : null);
  const [busy, setBusy] = useState(false);
  const isSelf = Boolean(selfUuid && selfUuid === userUuid);

  useEffect(() => {
    let active = true;
    (async () => {
      const [user, following] = await Promise.all([
        item.username ? Promise.resolve(null) : UserService.fetchByUuid(userUuid),
        isGuest ? Promise.resolve(false) : UserService.isFollowed(userUuid),
      ]);
      if (!active) return;
      if (user) setProfile(user);
      setFollowed(following);
    })();
    return () => {
      active = false;
    };
  }, [isGuest, item.username, userUuid]);

  const name = profile?.username ?? item.username ?? t('follows.defaultUser');
  const avatar = item.profilePictureUrl || profilePictureUrl(name);

  const onToggle = async () => {
    if (!requireAuth(t('guest.reasonFollow'))) return;
    if (busy || isSelf || followed === null) return;
    const next = !followed;
    setFollowed(next); // optimistic
    setBusy(true);
    try {
      const ok = next ? await UserService.follow(userUuid) : await UserService.unfollow(userUuid);
      if (!ok) {
        setFollowed(!next);
        toast.error();
      }
    } finally {
      setBusy(false);
    }
  };

  const trailing = isSelf ? null : followed === null ? (
    <Skeleton width={84} height={36} radius={Radius.pill} />
  ) : (
    <Button
      label={followed ? t('follows.followingBtn') : t('follows.followBtn')}
      variant={followed ? 'outline' : 'primary'}
      size="small"
      fullWidth={false}
      disabled={busy}
      onPress={onToggle}
      style={styles.followBtn}
    />
  );

  return (
    <ListRow
      title={`@${name}`}
      leading={<Avatar uri={avatar} name={name} size="md" />}
      trailing={trailing}
      chevron={false}
      onPress={
        isSelf || name === sessionUsername
          ? undefined
          : () => router.push({ pathname: '/user/[username]', params: { username: name } })
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: Spacing.three,
    paddingBottom: 0,
  },
  list: {
    flexGrow: 1,
    paddingBottom: Spacing.six,
    gap: Spacing.two,
  },
  footer: {
    marginVertical: Spacing.three,
  },
  followBtn: {
    minWidth: 96,
  },
});
