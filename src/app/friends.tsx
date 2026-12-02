import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  FriendService,
  type FriendshipItem,
  type FriendshipStatus,
  type UserSearchResult,
} from '@/lib/api/friend-service';
import { BlockService } from '@/lib/api/block-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

type FriendsTab = 'friends' | 'requests';

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString();
}

export default function FriendsScreen() {
  const { isGuest, isLoggedIn, username: sessionUsername } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const [tab, setTab] = useState<FriendsTab>('friends');
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [requests, setRequests] = useState<FriendshipItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searchStatuses, setSearchStatuses] = useState<Record<string, FriendshipStatus>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmRemoveUuid, setConfirmRemoveUuid] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (isGuest || !isLoggedIn) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const [friendList, pendingList, hidden] = await Promise.all([
        FriendService.listFriends(0, 50),
        FriendService.listPending(0, 50),
        BlockService.getHiddenIds(),
      ]);
      if (friendList === null || pendingList === null) {
        setError(t('friends.loadError'));
      } else {
        setError(null);
        setFriends(friendList.filter((f) => !hidden.has(f.otherUserUuid)));
        setRequests(pendingList.filter((f) => !hidden.has(f.otherUserUuid)));
      }
    } catch {
      setError(t('friends.loadError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isGuest, isLoggedIn, t]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (isGuest || !isLoggedIn) {
        await Promise.resolve();
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      try {
        const [friendList, pendingList, hidden] = await Promise.all([
          FriendService.listFriends(0, 50),
          FriendService.listPending(0, 50),
          BlockService.getHiddenIds(),
        ]);
        if (!active) return;
        if (friendList === null || pendingList === null) {
          setError(t('friends.loadError'));
        } else {
          setError(null);
          setFriends(friendList.filter((f) => !hidden.has(f.otherUserUuid)));
          setRequests(pendingList.filter((f) => !hidden.has(f.otherUserUuid)));
        }
      } catch {
        if (active) setError(t('friends.loadError'));
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isGuest, isLoggedIn, t]);

  const onSearch = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setToast(t('friends.searchHint'));
      return;
    }
    setSearching(true);
    setSearchPerformed(true);
    setToast(null);
    try {
      const [found, hidden] = await Promise.all([
        FriendService.searchUsers(trimmed, 0, 15),
        BlockService.getHiddenIds(),
      ]);
      const filtered = found.filter(
        (u) =>
          u.username.toLowerCase() !== (sessionUsername ?? '').toLowerCase() &&
          !(u.uuid && hidden.has(u.uuid)),
      );
      setSearchResults(filtered);

      const friendUsernames = new Map<string, FriendshipStatus>();
      for (const f of friends) {
        if (f.otherUsername) friendUsernames.set(f.otherUsername.toLowerCase(), 'ACCEPTED');
      }
      const nextStatuses: Record<string, FriendshipStatus> = {};
      for (const u of filtered) {
        const known = friendUsernames.get(u.username.toLowerCase());
        if (known) nextStatuses[u.username] = known;
      }
      setSearchStatuses((prev) => ({ ...prev, ...nextStatuses }));
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchPerformed(false);
  };

  const onSendRequest = async (user: UserSearchResult) => {
    if (busyKey) return;
    setBusyKey(`add:${user.username}`);
    setToast(null);
    try {
      const targetUuid = await FriendService.resolveTargetUuid(user);
      if (!targetUuid) {
        setToast(t('friends.requestFailed'));
        return;
      }
      const res = await FriendService.sendRequest(targetUuid);
      if (!res) {
        setToast(t('friends.requestFailed'));
        return;
      }
      setSearchStatuses((prev) => ({ ...prev, [user.username]: res.status }));
      setToast(t('friends.requestSent'));
      await loadAll();
    } finally {
      setBusyKey(null);
    }
  };

  const onAccept = async (item: FriendshipItem) => {
    if (busyKey) return;
    setBusyKey(`accept:${item.id}`);
    setToast(null);
    try {
      const ok = await FriendService.acceptRequest(item.id);
      if (!ok) {
        setToast(t('friends.actionError'));
        return;
      }
      setToast(t('friends.acceptSuccess'));
      await loadAll();
    } finally {
      setBusyKey(null);
    }
  };

  const onDecline = async (item: FriendshipItem) => {
    if (busyKey) return;
    setBusyKey(`decline:${item.id}`);
    setToast(null);
    try {
      const ok = await FriendService.declineRequest(item.id);
      if (!ok) {
        setToast(t('friends.actionError'));
        return;
      }
      setToast(t('friends.declineSuccess'));
      await loadAll();
    } finally {
      setBusyKey(null);
    }
  };

  const onRemove = async (item: FriendshipItem) => {
    if (busyKey) return;
    if (confirmRemoveUuid !== item.otherUserUuid) {
      setConfirmRemoveUuid(item.otherUserUuid);
      return;
    }
    setBusyKey(`remove:${item.otherUserUuid}`);
    setToast(null);
    try {
      const ok = await FriendService.removeFriend(item.otherUserUuid);
      if (!ok) {
        setToast(t('friends.actionError'));
        return;
      }
      setConfirmRemoveUuid(null);
      setToast(t('friends.removeSuccess'));
      await loadAll();
    } finally {
      setBusyKey(null);
    }
  };

  const openUserProfile = (targetUsername?: string) => {
    if (!targetUsername) return;
    router.push(`/user/${encodeURIComponent(targetUsername)}` as Href);
  };

  if (isGuest || !isLoggedIn) {
    return (
      <Screen safeArea contentStyle={styles.screen}>
        <Button
          label={t('common.back')}
          variant="subtle"
          size="small"
          fullWidth={false}
          onPress={() => router.back()}
        />
        <AppText variant="bigHeader">{t('friends.title')}</AppText>
        <View style={[styles.card, { backgroundColor: palette.prim }]}>
          <AppText variant="normalBody" tone="body">
            {t('friends.guestBody')}
          </AppText>
          <Button label={t('auth.logIn')} onPress={() => router.push('/(auth)/login')} />
          <Button
            label={t('auth.register')}
            variant="outline"
            onPress={() => router.push('/(auth)/register')}
          />
        </View>
      </Screen>
    );
  }

  const activeData = tab === 'friends' ? friends : requests;

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="bigHeader">{t('friends.title')}</AppText>

      <View style={styles.searchRow}>
        <View style={styles.searchInput}>
          <TextField
            label={t('friends.searchPlaceholder')}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={onSearch}
          />
        </View>
        <Button
          label={t('friends.searchButton')}
          size="medium"
          fullWidth={false}
          loading={searching}
          onPress={onSearch}
        />
        {searchPerformed ? (
          <Button
            label={t('friends.clearSearch')}
            variant="subtle"
            size="medium"
            fullWidth={false}
            onPress={clearSearch}
          />
        ) : null}
      </View>

      {toast ? (
        <AppText variant="smallBody" tone="success">
          {toast}
        </AppText>
      ) : null}

      {searchPerformed ? (
        <View style={[styles.searchBox, { backgroundColor: palette.prim }]}>
          <AppText variant="mediumHeader">{t('friends.searchResultsTitle')}</AppText>
          {searching ? (
            <ActivityIndicator color={palette.header} />
          ) : searchResults.length === 0 ? (
            <AppText variant="normalBody" tone="body">
              {t('friends.noSearchResults')}
            </AppText>
          ) : (
            searchResults.map((user) => {
              const status = searchStatuses[user.username];
              const isFriend = status === 'ACCEPTED';
              const isPending = status === 'PENDING';
              const buttonLabel = isFriend
                ? t('friends.alreadyFriends')
                : isPending
                  ? t('friends.pending')
                  : t('friends.addFriend');
              return (
                <Pressable
                  key={user.username}
                  style={[styles.row, { backgroundColor: palette.scnd }]}
                  onPress={() => openUserProfile(user.username)}>
                  <Image
                    source={{ uri: profilePictureUrl(user.username) }}
                    style={[styles.avatar, { backgroundColor: palette.prim }]}
                    contentFit="cover"
                  />
                  <View style={styles.rowInfo}>
                    <AppText variant="bigBody">@{user.username}</AppText>
                    {user.followers !== undefined ? (
                      <AppText variant="smallBody" tone="body">
                        {user.followers} {t('profile.followers')}
                      </AppText>
                    ) : null}
                  </View>
                  <Button
                    label={buttonLabel}
                    variant={isFriend || isPending ? 'outline' : 'primary'}
                    size="small"
                    fullWidth={false}
                    disabled={isFriend || isPending}
                    loading={busyKey === `add:${user.username}`}
                    onPress={() => onSendRequest(user)}
                  />
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      <View style={[styles.tabs, { backgroundColor: palette.prim }]}>
        <Pressable
          onPress={() => setTab('friends')}
          style={[styles.tab, tab === 'friends' && { backgroundColor: palette.scnd }]}>
          <AppText variant="smallBody" tone={tab === 'friends' ? 'header' : 'body'}>
            {t('friends.friendsTab', { count: friends.length })}
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => setTab('requests')}
          style={[styles.tab, tab === 'requests' && { backgroundColor: palette.scnd }]}>
          <AppText variant="smallBody" tone={tab === 'requests' ? 'header' : 'body'}>
            {t('friends.requestsTab', { count: requests.length })}
          </AppText>
        </Pressable>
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
          <Button label={t('common.retry')} size="medium" fullWidth={false} onPress={loadAll} />
        </View>
      ) : (
        <FlatList
          data={activeData}
          keyExtractor={(item) => item.id || item.otherUserUuid}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadAll();
              }}
              tintColor={palette.header}
              colors={[palette.header]}
            />
          }
          ListEmptyComponent={
            <AppText variant="normalBody" tone="body" style={styles.empty}>
              {tab === 'friends' ? t('friends.noFriends') : t('friends.noRequests')}
            </AppText>
          }
          renderItem={({ item }) => {
            const label = item.otherUsername
              ? `@${item.otherUsername}`
              : item.otherUserUuid.slice(0, 8);
            const avatarName = item.otherUsername || item.otherUserUuid;
            const dateStr = formatShortDate(item.createdAt);

            return (
              <Pressable
                style={[styles.row, { backgroundColor: palette.prim }]}
                onPress={() => openUserProfile(item.otherUsername)}>
                <Image
                  source={{ uri: profilePictureUrl(avatarName) }}
                  style={[styles.avatar, { backgroundColor: palette.scnd }]}
                  contentFit="cover"
                />
                <View style={styles.rowInfo}>
                  <AppText variant="bigBody">{label}</AppText>
                  {tab === 'requests' && dateStr ? (
                    <AppText variant="smallBody" tone="body">
                      {t('friends.requestedOn', { date: dateStr })}
                    </AppText>
                  ) : null}
                </View>

                {tab === 'friends' ? (
                  <Button
                    label={
                      confirmRemoveUuid === item.otherUserUuid
                        ? t('friends.removeConfirm')
                        : t('friends.remove')
                    }
                    variant={confirmRemoveUuid === item.otherUserUuid ? 'danger' : 'subtle'}
                    size="small"
                    fullWidth={false}
                    loading={busyKey === `remove:${item.otherUserUuid}`}
                    onPress={() => onRemove(item)}
                  />
                ) : (
                  <View style={styles.requestActions}>
                    <Button
                      label={t('friends.accept')}
                      variant="primary"
                      size="small"
                      fullWidth={false}
                      loading={busyKey === `accept:${item.id}`}
                      onPress={() => onAccept(item)}
                    />
                    <Button
                      label={t('friends.decline')}
                      variant="subtle"
                      size="small"
                      fullWidth={false}
                      loading={busyKey === `decline:${item.id}`}
                      onPress={() => onDecline(item)}
                    />
                  </View>
                )}
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: Spacing.three,
    paddingBottom: 0,
  },
  card: {
    borderRadius: Radius.card,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  searchInput: {
    flex: 1,
  },
  searchBox: {
    borderRadius: Radius.card,
    padding: Spacing.three,
    gap: Spacing.two,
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  list: {
    paddingBottom: Spacing.six,
    gap: Spacing.two,
  },
  empty: {
    textAlign: 'center',
    paddingTop: Spacing.five,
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
  rowInfo: {
    flex: 1,
    gap: Spacing.half,
  },
  requestActions: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
});
