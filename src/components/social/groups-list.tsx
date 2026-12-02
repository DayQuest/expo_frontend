import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl } from '@/components/ui/refresh';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { useToast } from '@/components/ui/toast';
import { IconButton } from '@/components/ui/touchable';
import { Spacing } from '@/constants/theme';
import { GroupService, type Group, type GroupInvite } from '@/lib/api/group-service';
import { useI18n } from '@/lib/i18n';

type Props = {
  /** The friends-tab header (title, search, segmented control) shown above the list. */
  header: React.ReactElement;
  /** Reports how many groups the user is in, for the segment label. */
  onCount?: (count: number) => void;
};

/** The "Groups" segment of the friends tab: pending invites, then my groups. */
export function GroupsList({ header, onCount }: Props) {
  const { t } = useI18n();
  const toast = useToast();
  const [groups, setGroups] = useState<Group[]>([]);
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [mine, pending] = await Promise.all([GroupService.listMine(), GroupService.listInvites()]);
    if (mine === null) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setGroups(mine);
    setInvites(pending ?? []);
    onCount?.(mine.length);
  }, [onCount]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await load();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [load]);

  const refreshControl = useRefreshControl(refreshing, async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  });

  const answerInvite = async (invite: GroupInvite, accept: boolean) => {
    if (busyKey) return;
    setBusyKey(`${accept ? 'join' : 'decline'}:${invite.id}`);
    try {
      const ok = accept
        ? await GroupService.acceptInvite(invite.id)
        : await GroupService.declineInvite(invite.id);
      if (!ok) {
        toast.error(t('groups.actionError'));
        return;
      }
      toast.success(t(accept ? 'groups.joined' : 'groups.inviteDeclined'));
      await load();
      if (accept) router.push({ pathname: '/group/[id]', params: { id: invite.groupId } });
    } finally {
      setBusyKey(null);
    }
  };

  const listHeader = (
    <View style={styles.header}>
      {header}
      <Button
        label={t('groups.create')}
        icon="group-add"
        variant="outline"
        onPress={() => router.push('/group/create')}
      />
      {invites.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="smallBody" tone="body" style={styles.sectionLabel}>
            {t('groups.invitesTitle')}
          </AppText>
          {invites.map((invite) => (
            <ListRow
              key={invite.id}
              icon="mail"
              title={t('groups.inviteTo', { group: invite.groupName ?? '…' })}
              chevron={false}
              trailing={
                <View style={styles.inviteActions}>
                  <IconButton
                    icon="close"
                    accessibilityLabel={t('friends.decline')}
                    disabled={Boolean(busyKey)}
                    onPress={() => answerInvite(invite, false)}
                  />
                  <Button
                    label={t('groups.join')}
                    size="small"
                    fullWidth={false}
                    loading={busyKey === `join:${invite.id}`}
                    onPress={() => answerInvite(invite, true)}
                  />
                </View>
              }
            />
          ))}
        </View>
      ) : null}
    </View>
  );

  const emptyState = loading ? (
    <SkeletonList rows={3} />
  ) : failed ? (
    <ErrorState message={t('groups.loadError')} onRetry={() => load()} />
  ) : (
    <EmptyState icon="groups" title={t('groups.noGroups')} />
  );

  return (
    <FlatList
      data={loading || failed ? [] : groups}
      keyExtractor={(g) => g.id}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={emptyState}
      renderItem={({ item }) => (
        <ListRow
          icon="groups"
          title={item.name}
          subtitle={t('groups.memberCount', { count: item.memberCount })}
          onPress={() => router.push({ pathname: '/group/[id]', params: { id: item.id } })}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.three,
    marginBottom: Spacing.three,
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
  inviteActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
