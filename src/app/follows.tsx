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
import { Palette, Radius, Spacing } from '@/constants/theme';
import { profilePictureUrl, UserService, type UserProfile } from '@/lib/api/user-service';
import { AuthService } from '@/lib/auth/auth-service';
import { useAuth } from '@/lib/auth/auth-context';
import { firstParam } from '@/lib/route-params';

type TabKey = 'followers' | 'following';
const PAGE_SIZE = 20;

/**
 * Followers / Following as a mobile list (not a table).
 * API returns UUIDs; each row resolves username + follow state.
 */
export default function FollowsScreen() {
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
  const [ids, setIds] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listTab, setListTab] = useState(tab);
  if (tab !== listTab) {
    setListTab(tab);
    setIds([]);
    setPage(0);
    setHasMore(true);
    setLoading(true);
    setError(null);
  }

  const load = useCallback(
    async (nextTab: TabKey, nextPage: number, append: boolean) => {
      if (!uuid) {
        await Promise.resolve();
        setError('Missing user.');
        setLoading(false);
        return;
      }
      if (append) setLoadingMore(true);

      try {
        const batch =
          nextTab === 'followers'
            ? await UserService.listFollowers(uuid, nextPage, PAGE_SIZE)
            : await UserService.listFollowing(uuid, nextPage, PAGE_SIZE);

        setHasMore(batch.length >= PAGE_SIZE);
        setPage(nextPage);
        setIds((prev) => {
          if (!append) return batch;
          const seen = new Set(prev);
          return [...prev, ...batch.filter((id) => !seen.has(id))];
        });
      } catch {
        if (!append) setError('Could not load list.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [uuid],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!uuid) {
        await Promise.resolve();
        if (!cancelled) {
          setError('Missing user.');
          setLoading(false);
        }
        return;
      }

      try {
        const batch =
          tab === 'followers'
            ? await UserService.listFollowers(uuid, 0, PAGE_SIZE)
            : await UserService.listFollowing(uuid, 0, PAGE_SIZE);
        if (cancelled) return;
        setHasMore(batch.length >= PAGE_SIZE);
        setPage(0);
        setIds(batch);
      } catch {
        if (!cancelled) setError('Could not load list.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, uuid]);

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <Button
        label="Back"
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="largeHeader">@{username || 'user'}</AppText>

      <View style={styles.tabs}>
        {([
          { key: 'followers', label: 'Followers' },
          { key: 'following', label: 'Following' },
        ] as const).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              style={[styles.tab, active && styles.tabActive]}>
              <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Palette.header} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <AppText variant="normalBody" tone="body">
            {error}
          </AppText>
          <Button label="Retry" size="medium" onPress={() => load(tab, 0, false)} />
        </View>
      ) : (
        <FlatList
          data={ids}
          keyExtractor={(item) => item}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <AppText variant="normalBody" tone="body" style={styles.empty}>
              {tab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
            </AppText>
          }
          renderItem={({ item }) => <FollowRow userUuid={item} />}
          onEndReached={() => {
            if (!hasMore || loadingMore || loading) return;
            load(tab, page + 1, true);
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={Palette.header} style={styles.footer} /> : null
          }
        />
      )}
    </Screen>
  );
}

function FollowRow({ userUuid }: { userUuid: string }) {
  const { username: sessionUsername } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [followed, setFollowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isSelf, setIsSelf] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [user, following, selfUuid] = await Promise.all([
        UserService.fetchByUuid(userUuid),
        UserService.isFollowed(userUuid),
        AuthService.getUserUUID(),
      ]);
      if (!active) return;
      setProfile(user);
      setFollowed(following);
      setIsSelf(Boolean(selfUuid && selfUuid === userUuid));
    })();
    return () => {
      active = false;
    };
  }, [userUuid]);

  const name = profile?.username ?? 'User';
  const avatar = profilePictureUrl(name);

  const onToggle = async () => {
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
      style={styles.row}
      onPress={() => {
        if (isSelf || name === sessionUsername) return;
        router.push({ pathname: '/user/[username]', params: { username: name } });
      }}>
      <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" recyclingKey={name} />
      <AppText variant="bigBody" style={styles.rowName}>
        @{name}
      </AppText>
      {!isSelf ? (
        <Button
          label={followed ? 'Following' : 'Follow'}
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
    backgroundColor: Palette.prim,
    borderRadius: Radius.pill,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  tabActive: {
    backgroundColor: Palette.scnd,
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
    backgroundColor: Palette.prim,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.scnd,
  },
  rowName: {
    flex: 1,
  },
});
