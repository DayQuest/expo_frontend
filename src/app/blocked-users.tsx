import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BlockService, type BlockedUser } from '@/lib/api/block-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

export default function BlockedUsersScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const { isLoggedIn } = useAuth();

  const [items, setItems] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unblocking, setUnblocking] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isLoggedIn) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await BlockService.listBlocked(0, 100);
      if (result === null) {
        setError(t('blockedUsers.loadError'));
      } else {
        setItems(result);
        setError(null);
      }
    } catch {
      setError(t('blockedUsers.loadError'));
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn, t]);

  useEffect(() => {
    if (!isLoggedIn) return;
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      try {
        const result = await BlockService.listBlocked(0, 100);
        if (!active) return;
        if (result === null) {
          setError(t('blockedUsers.loadError'));
        } else {
          setItems(result);
          setError(null);
        }
      } catch {
        if (active) setError(t('blockedUsers.loadError'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isLoggedIn, t]);

  const onUnblock = async (blocked: BlockedUser) => {
    if (unblocking) return;
    setUnblocking(blocked.blockedUuid);
    try {
      const ok = await BlockService.unblock(blocked.blockedUuid);
      if (!ok) {
        setToast(t('blockedUsers.unblockError'));
        return;
      }
      setItems((prev) => prev.filter((item) => item.blockedUuid !== blocked.blockedUuid));
      setToast(t('blockedUsers.unblockSuccess'));
    } finally {
      setUnblocking(null);
    }
  };

  if (!isLoggedIn) {
    return (
      <Screen safeArea contentStyle={styles.screen}>
        <Button
          label={t('common.back')}
          variant="subtle"
          size="small"
          fullWidth={false}
          onPress={() => router.back()}
        />
        <AppText variant="largeHeader">{t('blockedUsers.title')}</AppText>
        <AppText variant="normalBody" tone="body">
          {t('guest.actionRequiredBody')}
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
      </Screen>
    );
  }

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="largeHeader">{t('blockedUsers.title')}</AppText>
      <AppText variant="smallBody" tone="body">
        {t('blockedUsers.subtitle')}
      </AppText>
      {toast ? (
        <AppText variant="smallBody" tone="success">
          {toast}
        </AppText>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.header} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <AppText variant="normalBody" tone="body">
            {error}
          </AppText>
          <Button label={t('common.retry')} size="medium" onPress={() => void load()} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.blockedUuid}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <AppText variant="normalBody" tone="body" style={styles.empty}>
              {t('blockedUsers.empty')}
            </AppText>
          }
          renderItem={({ item }) => {
            const name = item.username ?? t('blockedUsers.unknown');
            return (
              <View style={[styles.row, { backgroundColor: palette.prim }]}>
                <Image
                  source={{ uri: profilePictureUrl(item.username ?? item.blockedUuid) }}
                  style={[styles.avatar, { backgroundColor: palette.scnd }]}
                  contentFit="cover"
                />
                <AppText variant="normalBody" style={styles.rowName} numberOfLines={1}>
                  {item.username ? `@${name}` : name}
                </AppText>
                <Button
                  label={t('blockedUsers.unblock')}
                  variant="outline"
                  size="small"
                  fullWidth={false}
                  loading={unblocking === item.blockedUuid}
                  onPress={() => void onUnblock(item)}
                />
              </View>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  list: {
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  empty: {
    textAlign: 'center',
    padding: Spacing.four,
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
