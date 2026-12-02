import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { useToast } from '@/components/ui/toast';
import { Spacing } from '@/constants/theme';
import { BlockService, type BlockedUser } from '@/lib/api/block-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

export default function BlockedUsersScreen() {
  const { t } = useI18n();
  const { isLoggedIn } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(isLoggedIn);
  const [failed, setFailed] = useState(false);
  const [unblocking, setUnblocking] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const result = await BlockService.listBlocked(0, 100);
      if (result === null) setFailed(true);
      else setItems(result);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    let active = true;
    (async () => {
      try {
        const result = await BlockService.listBlocked(0, 100);
        if (!active) return;
        if (result === null) setFailed(true);
        else setItems(result);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isLoggedIn]);

  const onUnblock = async (blocked: BlockedUser) => {
    if (unblocking) return;
    setUnblocking(blocked.blockedUuid);
    try {
      const ok = await BlockService.unblock(blocked.blockedUuid);
      if (!ok) {
        toast.error(t('blockedUsers.unblockError'));
        return;
      }
      setItems((prev) => prev.filter((item) => item.blockedUuid !== blocked.blockedUuid));
      toast.success(t('blockedUsers.unblockSuccess'));
    } finally {
      setUnblocking(null);
    }
  };

  if (!isLoggedIn) {
    return (
      <Screen safeArea contentStyle={styles.screen}>
        <ScreenHeader title={t('blockedUsers.title')} />
        <Card style={styles.guestCard}>
          <AppText variant="normalBody" tone="body">
            {t('guest.actionRequiredBody')}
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

  const renderEmpty = () => {
    if (loading) return <SkeletonList rows={4} />;
    if (failed) {
      return <ErrorState message={t('blockedUsers.loadError')} retrying={loading} onRetry={load} />;
    }
    return <EmptyState icon="block" title={t('blockedUsers.empty')} />;
  };

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <FlatList
        data={loading || failed ? [] : items}
        keyExtractor={(item) => item.blockedUuid}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <ScreenHeader title={t('blockedUsers.title')} subtitle={t('blockedUsers.subtitle')} />
        }
        ListHeaderComponentStyle={styles.header}
        ListEmptyComponent={renderEmpty()}
        renderItem={({ item }) => {
          const name = item.username ?? t('blockedUsers.unknown');
          return (
            <ListRow
              title={item.username ? `@${name}` : name}
              leading={
                <Avatar uri={profilePictureUrl(item.username ?? item.blockedUuid)} name={item.username} />
              }
              trailing={
                <Button
                  label={t('blockedUsers.unblock')}
                  variant="outline"
                  size="small"
                  fullWidth={false}
                  loading={unblocking === item.blockedUuid}
                  onPress={() => void onUnblock(item)}
                />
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
    marginBottom: Spacing.three,
  },
  list: {
    flexGrow: 1,
    gap: Spacing.two,
    paddingBottom: Spacing.six,
  },
});
