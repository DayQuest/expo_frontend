import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listTab, setListTab] = useState(tab);
  if (tab !== listTab) {
    setListTab(tab);
    setItems([]);
    setPage(0);
    setHasMore(true);
    setLoading(true);
    setError(null);
  }

  const load = useCallback(
    async (nextTab: TabKey, nextPage: number, append: boolean) => {
      if (!uuid) {
        await Promise.resolve();
        setError(t('follows.missingUser'));
        setLoading(false);
        return;
      }
      if (append) setLoadingMore(true);

      try {
        const [batch, hidden] = await Promise.all([
          nextTab === 'followers'
            ? UserService.listFollowers(uuid, nextPage, PAGE_SIZE)
            : UserService.listFollowing(uuid, nextPage, PAGE_SIZE),
          BlockService.getHiddenIds(),
        ]);
        const visible = batch.filter((entry) => !hidden.has(entry.uuid));

        setHasMore(batch.length >= PAGE_SIZE);
        setPage(nextPage);
        setItems((prev) => {
          if (!append) return visible;
          const seen = new Set(prev.map((entry) => entry.uuid));
          return [...prev, ...visible.filter((entry) => !seen.has(entry.uuid))];
        });
      } catch {
        if (!append) setError(t('follows.loadError'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [t, uuid],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!uuid) {
        await Promise.resolve();
        if (!cancelled) {
          setError(t('follows.missingUser'));
          setLoading(false);
        }
        return;
      }

      try {
        const [batch, hidden] = await Promise.all([
          tab === 'followers'
            ? UserService.listFollowers(uuid, 0, PAGE_SIZE)
            : UserService.listFollowing(uuid, 0, PAGE_SIZE),
          BlockService.getHiddenIds(),
        ]);
        if (cancelled) return;
        const visible = batch.filter((entry) => !hidden.has(entry.uuid));
        setHasMore(batch.length >= PAGE_SIZE);
        setPage(0);
        setItems(visible);
      } catch {
        if (!cancelled) setError(t('follows.loadError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, t, uuid]);

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="largeHeader">@{username || 'user'}</AppText>

      <View style={[styles.tabs, { backgroundColor: palette.prim }]}>
        {(
          [
            { key: 'followers', label: t('follows.followersTab') },
            { key: 'following', label: t('follows.followingTab') },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              style={[styles.tab, active && { backgroundColor: palette.scnd }]}>
              <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.header} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <AppText variant="normalBody" tone="body">
            {error}
          </AppText>
          <Button label={t('common.retry')} size="medium" onPress={() => load(tab, 0, false)} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.uuid}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <AppText variant="normalBody" tone="body" style={styles.empty}>
              {tab === 'followers' ? t('follows.noFollowers') : t('follows.noFollowing')}
            </AppText>
          }
          renderItem={({ item }) => <FollowRow item={item} />}
          onEndReached={() => {
            if (!hasMore || loadingMore || loading) return;
            load(tab, page + 1, true);
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={palette.header} style={styles.footer} /> : null
          }
        />
      )}
    </Screen>
  );
}

function FollowRow({ item }: { item: FollowUserItem }) {
  const userUuid = item.uuid;
  const { username: sessionUsername, isGuest, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const [profile, setProfile] = useState<UserProfile | null>(
    item.username ? { uuid: item.uuid, username: item.username } : null,
  );
  const [followed, setFollowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isSelf, setIsSelf] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [user, following, selfUuid] = await Promise.all([
        item.username ? Promise.resolve(null) : UserService.fetchByUuid(userUuid),
        isGuest ? Promise.resolve(false) : UserService.isFollowed(userUuid),
        isGuest ? Promise.resolve(null) : AuthService.getUserUUID(),
      ]);
      if (!active) return;
      if (user) setProfile(user);
      setFollowed(following);
      setIsSelf(Boolean(selfUuid && selfUuid === userUuid));
    })();
    return () => {
      active = false;
    };
  }, [isGuest, item.username, userUuid]);

  const name = profile?.username ?? item.username ?? t('follows.defaultUser');
  const avatar = item.profilePictureUrl || profilePictureUrl(name);

  const onToggle = async () => {
    if (!requireAuth(t('guest.reasonFollow'))) return;
    if (busy || isSelf) return;
    setBusy(true);
    try {
      const ok = followed
        ? await UserService.unfollow(userUuid)
        : await UserService.follow(userUuid);
      if (ok) setFollowed(!followed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      style={[styles.row, { backgroundColor: palette.prim }]}
      onPress={() => {
        if (isSelf || name === sessionUsername) return;
        router.push({ pathname: '/user/[username]', params: { username: name } });
      }}>
      <Image
        source={{ uri: avatar }}
        style={[styles.avatar, { backgroundColor: palette.scnd }]}
        contentFit="cover"
        recyclingKey={name}
      />
      <AppText variant="bigBody" style={styles.rowName}>
        @{name}
      </AppText>
      {!isSelf ? (
        <Button
          label={followed ? t('follows.followingBtn') : t('follows.followBtn')}
          variant={followed ? 'outline' : 'primary'}
          size="small"
          fullWidth={false}
          loading={busy}
          onPress={onToggle}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: Spacing.three,
    paddingBottom: 0,
  },
  tabs: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    padding: Spacing.one,
    gap: Spacing.one,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  list: {
    paddingBottom: Spacing.six,
    gap: Spacing.two,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  empty: {
    textAlign: 'center',
    paddingTop: Spacing.six,
  },
  footer: {
    marginVertical: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  rowName: {
    flex: 1,
  },
});
