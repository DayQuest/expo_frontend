import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { type Edge } from 'react-native-safe-area-context';

import { GroupsList } from '@/components/social/groups-list';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { IconButton } from '@/components/ui/touchable';
import { Spacing } from '@/constants/theme';
import { BlockService } from '@/lib/api/block-service';
import { GroupService } from '@/lib/api/group-service';
import {
  FriendService,
  type FriendshipItem,
  type FriendshipStatus,
  type UserSearchResult,
} from '@/lib/api/friend-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

type FriendsTab = 'friends' | 'requests' | 'groups';

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString();
}

type LoadResult = { friends: FriendshipItem[]; requests: FriendshipItem[] } | null;

async function fetchFriendLists(): Promise<LoadResult> {
  const [friendList, pendingList, hidden] = await Promise.all([
    FriendService.listFriends(0, 50),
    FriendService.listPending(0, 50),
    BlockService.getHiddenIds(),
  ]);
  if (friendList === null || pendingList === null) return null;
  return {
    friends: friendList.filter((f) => !hidden.has(f.otherUserUuid)),
    requests: pendingList.filter((f) => !hidden.has(f.otherUserUuid)),
  };
}

/** The tab bar pads the bottom inset; padding it here too leaves an empty strip. */
const TAB_EDGES: Edge[] = ['top'];

export default function FriendsScreen() {
  const { isGuest, isLoggedIn, username: sessionUsername } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const signedIn = !isGuest && isLoggedIn;

  const [tab, setTab] = useState<FriendsTab>('friends');
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [requests, setRequests] = useState<FriendshipItem[]>([]);
  const [groupCount, setGroupCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(signedIn);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searchStatuses, setSearchStatuses] = useState<Record<string, FriendshipStatus>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmRemoveUuid, setConfirmRemoveUuid] = useState<string | null>(null);

  const applyLists = (result: NonNullable<LoadResult>) => {
    setFriends(result.friends);
    setRequests(result.requests);
  };

  /** retry: full loading state; refresh: pull/refresh indicator; silent: after an action. */
  const reload = useCallback(async (mode: 'retry' | 'refresh' | 'silent') => {
    if (mode === 'retry') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const result = await fetchFriendLists();
      if (result === null) {
        if (mode !== 'silent') setFailed(true);
        return;
      }
      setFailed(false);
      applyLists(result);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    (async () => {
      try {
        const result = await fetchFriendLists();
        if (!active) return;
        if (result === null) setFailed(true);
        else applyLists(result);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [signedIn]);

  // Segment label count before the groups segment is ever opened.
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    GroupService.listMine().then((groups) => {
      if (active && groups) setGroupCount(groups.length);
    });
    return () => {
      active = false;
    };
  }, [signedIn]);

  const refreshControl = useRefreshControl(refreshing, () => reload('refresh'));

  const onSearch = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      toast.show(t('friends.searchHint'));
      return;
    }
    setSearching(true);
    setSearchPerformed(true);
    setSearchFailed(false);
    try {
      const [found, hidden] = await Promise.all([
        FriendService.searchUsers(trimmed, 0, 15),
        BlockService.getHiddenIds(),
      ]);
      if (found === null) {
        setSearchFailed(true);
        setSearchResults([]);
        return;
      }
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
    setSearchFailed(false);
  };

  /** Runs one friend action with a busy key, toasts the outcome, then refreshes quietly. */
  const runAction = async (
    key: string,
    action: () => Promise<boolean>,
    successMessage: string,
    failureMessage = t('friends.actionError'),
  ) => {
    if (busyKey) return false;
    setBusyKey(key);
    try {
      const ok = await action();
      if (!ok) {
        toast.error(failureMessage);
        return false;
      }
      toast.success(successMessage);
      await reload('silent');
      return true;
    } finally {
      setBusyKey(null);
    }
  };

  const onSendRequest = (user: UserSearchResult) =>
    runAction(
      `add:${user.username}`,
      async () => {
        const targetUuid = await FriendService.resolveTargetUuid(user);
        if (!targetUuid) return false;
        const res = await FriendService.sendRequest(targetUuid);
        if (!res) return false;
        setSearchStatuses((prev) => ({ ...prev, [user.username]: res.status }));
        return true;
      },
      t('friends.requestSent'),
      t('friends.requestFailed'),
    );

  const onRemove = async (item: FriendshipItem) => {
    if (confirmRemoveUuid !== item.otherUserUuid) {
      setConfirmRemoveUuid(item.otherUserUuid);
      return;
    }
    const ok = await runAction(
      `remove:${item.otherUserUuid}`,
      () => FriendService.removeFriend(item.otherUserUuid),
      t('friends.removeSuccess'),
    );
    if (ok) setConfirmRemoveUuid(null);
  };

  const openUserProfile = (targetUsername?: string) => {
    if (!targetUsername) return;
    router.push(`/user/${encodeURIComponent(targetUsername)}` as Href);
  };

  if (!signedIn) {
    return (
      <Screen safeArea edges={TAB_EDGES} contentStyle={styles.screen}>
        <ScreenHeader title={t('friends.title')} onBack={null} />
        <Card style={styles.guestCard}>
          <AppText variant="normalBody" tone="body">
            {t('friends.guestBody')}
          </AppText>
          <Button label={t('auth.logIn')} onPress={() => router.push('/(auth)/login')} />
          <Button
            label={t('auth.register')}
            variant="outline"
            onPress={() => router.push('/(auth)/register')}
          />
        </Card>
      </Screen>
    );
  }

  const activeData = tab === 'friends' ? friends : requests;

  const renderSearchResults = () => {
    if (!searchPerformed) return null;
    let body: React.ReactNode;
    if (searching) {
      body = <SkeletonList rows={2} />;
    } else if (searchFailed) {
      body = <ErrorState compact onRetry={onSearch} />;
    } else if (searchResults.length === 0) {
      body = <EmptyState compact icon="person-search" title={t('friends.noSearchResults')} />;
    } else {
      body = searchResults.map((user) => {
        const status = searchStatuses[user.username];
        const isFriend = status === 'ACCEPTED';
        const isPending = status === 'PENDING';
        const buttonLabel = isFriend
          ? t('friends.alreadyFriends')
          : isPending
            ? t('friends.pending')
            : t('friends.addFriend');
        return (
          <ListRow
            key={user.username}
            title={`@${user.username}`}
            subtitle={
              user.followers !== undefined
                ? `${user.followers} ${t('profile.followers')}`
                : undefined
            }
            leading={<Avatar uri={profilePictureUrl(user.username)} name={user.username} />}
            onPress={() => openUserProfile(user.username)}
            chevron={false}
            trailing={
              <Button
                label={buttonLabel}
                variant={isFriend || isPending ? 'outline' : 'primary'}
                size="small"
                fullWidth={false}
                disabled={isFriend || isPending}
                loading={busyKey === `add:${user.username}`}
                onPress={() => onSendRequest(user)}
              />
            }
          />
        );
      });
    }
    return (
      <View style={styles.section}>
        <AppText variant="smallBody" tone="body" style={styles.sectionLabel}>
          {t('friends.searchResultsTitle')}
        </AppText>
        {body}
      </View>
    );
  };

  const header = (
    <View style={styles.header}>
      {/* A tab now, not a pushed screen: no back arrow. */}
      <ScreenHeader title={t('friends.title')} onBack={null} />
      <View style={styles.searchRow}>
        <TextField
          placeholder={t('friends.searchPlaceholder')}
          accessibilityLabel={t('friends.searchPlaceholder')}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={onSearch}
          containerStyle={styles.searchField}
        />
        {searchPerformed ? (
          <IconButton
            icon="close"
            accessibilityLabel={t('friends.clearSearch')}
            onPress={clearSearch}
          />
        ) : null}
        <IconButton
          icon="search"
          filled
          accessibilityLabel={t('friends.searchButton')}
          disabled={searching}
          onPress={onSearch}
        />
      </View>
      {renderSearchResults()}
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'friends', label: t('friends.friendsTab', { count: friends.length }) },
          { key: 'requests', label: t('friends.requestsTab', { count: requests.length }) },
          { key: 'groups', label: t('groups.tab', { count: groupCount ?? '…' }) },
        ]}
      />
    </View>
  );

  if (tab === 'groups') {
    return (
      <Screen safeArea edges={TAB_EDGES} contentStyle={styles.screen}>
        <GroupsList header={header} onCount={setGroupCount} />
      </Screen>
    );
  }

  const renderListState = () => {
    if (loading) return <SkeletonList rows={4} />;
    if (failed) {
      return (
        <ErrorState
          message={t('friends.loadError')}
          retrying={loading}
          onRetry={() => reload('retry')}
        />
      );
    }
    return (
      <EmptyState
        icon={tab === 'friends' ? 'group' : 'mark-email-unread'}
        title={tab === 'friends' ? t('friends.noFriends') : t('friends.noRequests')}
      />
    );
  };

  return (
    <Screen safeArea edges={TAB_EDGES} contentStyle={styles.screen}>
      <FlatList
        data={loading || failed ? [] : activeData}
        keyExtractor={(item) => item.id || item.otherUserUuid}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        ListHeaderComponent={header}
        ListEmptyComponent={renderListState()}
        renderItem={({ item }) => {
          const label = item.otherUsername
            ? `@${item.otherUsername}`
            : item.otherUserUuid.slice(0, 8);
          const avatarName = item.otherUsername || item.otherUserUuid;
          const dateStr = formatShortDate(item.createdAt);
          const confirming = confirmRemoveUuid === item.otherUserUuid;

          return (
            <ListRow
              title={label}
              subtitle={
                tab === 'requests' && dateStr
                  ? t('friends.requestedOn', { date: dateStr })
                  : undefined
              }
              leading={<Avatar uri={profilePictureUrl(avatarName)} name={item.otherUsername} />}
              onPress={() => openUserProfile(item.otherUsername)}
              chevron={false}
              trailing={
                tab === 'friends' ? (
                  <Button
                    label={confirming ? t('friends.removeConfirm') : t('friends.remove')}
                    variant={confirming ? 'danger' : 'subtle'}
                    size="small"
                    fullWidth={false}
                    loading={busyKey === `remove:${item.otherUserUuid}`}
                    onPress={() => onRemove(item)}
                  />
                ) : (
                  <View style={styles.requestActions}>
                    <IconButton
                      icon="close"
                      accessibilityLabel={t('friends.decline')}
                      disabled={Boolean(busyKey)}
                      onPress={() =>
                        runAction(
                          `decline:${item.id}`,
                          () => FriendService.declineRequest(item.id),
                          t('friends.declineSuccess'),
                        )
                      }
                    />
                    <Button
                      label={t('friends.accept')}
                      size="small"
                      fullWidth={false}
                      loading={busyKey === `accept:${item.id}`}
                      onPress={() =>
                        runAction(
                          `accept:${item.id}`,
                          () => FriendService.acceptRequest(item.id),
                          t('friends.acceptSuccess'),
                        )
                      }
                    />
                  </View>
                )
              }
            />
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingBottom: 0,
  },
  guestCard: {
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  header: {
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  searchField: {
    flex: 1,
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    marginLeft: Spacing.one,
  },
  list: {
    flexGrow: 1,
    paddingBottom: Spacing.six,
    gap: Spacing.two,
  },
  requestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
