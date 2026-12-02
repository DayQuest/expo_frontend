import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService, type UserSessionInfo } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';

function formatSessionDate(raw: string | null | undefined, locale: string): string {
  if (!raw) return '-';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US');
}

export default function SessionsScreen() {
  const { palette } = useTheme();
  const { t, language } = useI18n();
  const { isLoggedIn } = useAuth();

  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isLoggedIn) {
      setSessions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await AuthService.listSessions();
      if (result === null) {
        setError(t('sessions.loadError'));
      } else {
        setSessions(result);
        setError(null);
      }
    } catch {
      setError(t('sessions.loadError'));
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
        const result = await AuthService.listSessions();
        if (!active) return;
        if (result === null) {
          setError(t('sessions.loadError'));
        } else {
          setSessions(result);
          setError(null);
        }
      } catch {
        if (active) setError(t('sessions.loadError'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isLoggedIn, t]);

  const onRevoke = async (session: UserSessionInfo) => {
    if (busyId || revokingAll) return;
    setBusyId(session.id);
    setToast(null);
    try {
      const ok = await AuthService.revokeSession(session.id);
      if (!ok) {
        setToast(t('sessions.revokeError'));
        return;
      }
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
      setToast(t('sessions.revokeSuccess'));
    } finally {
      setBusyId(null);
    }
  };

  const onRevokeAllOthers = async () => {
    if (busyId || revokingAll) return;
    setRevokingAll(true);
    setToast(null);
    try {
      const result = await AuthService.revokeAllOtherSessions();
      if (!result.ok) {
        setToast(t('sessions.revokeError'));
        return;
      }
      setSessions((prev) => prev.filter((item) => item.current));
      setToast(t('sessions.revokeAllSuccess', { count: result.revokedCount }));
    } finally {
      setRevokingAll(false);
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
        <AppText variant="largeHeader">{t('sessions.title')}</AppText>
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

  const hasOtherSessions = sessions.some((item) => !item.current);

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="largeHeader">{t('sessions.title')}</AppText>
      <AppText variant="smallBody" tone="body">
        {t('sessions.subtitle')}
      </AppText>
      {toast ? (
        <AppText variant="smallBody" tone="success">
          {toast}
        </AppText>
      ) : null}

      {hasOtherSessions ? (
        <Button
          label={t('sessions.revokeAllOthers')}
          variant="danger"
          size="medium"
          loading={revokingAll}
          onPress={() => void onRevokeAllOthers()}
        />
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
          data={sessions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <AppText variant="normalBody" tone="body" style={styles.empty}>
              {t('sessions.empty')}
            </AppText>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.prim, borderColor: palette.border },
              ]}>
              <View style={styles.cardHeader}>
                <AppText variant="mediumHeader" numberOfLines={1} style={styles.deviceText}>
                  {item.deviceInfo?.trim() || t('sessions.unknownDevice')}
                </AppText>
                {item.current ? (
                  <View style={[styles.badge, { backgroundColor: palette.success }]}>
                    <AppText variant="smallBody" style={[styles.badgeText, { color: palette.successText }]}>
                      {t('sessions.currentDevice')}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {item.ipAddress ? (
                <AppText variant="smallBody" tone="body">
                  {t('sessions.ipLabel', { ip: item.ipAddress })}
                </AppText>
              ) : null}
              <AppText variant="smallBody" tone="body">
                {t('sessions.createdAt', {
                  date: formatSessionDate(item.createdAt, language),
                })}
              </AppText>
              <AppText variant="smallBody" tone="body">
                {t('sessions.lastUsedAt', {
                  date: formatSessionDate(item.lastUsedAt, language),
                })}
              </AppText>

              {!item.current ? (
                <Button
                  label={t('sessions.revoke')}
                  variant="outline"
                  size="small"
                  loading={busyId === item.id}
                  disabled={revokingAll}
                  onPress={() => void onRevoke(item)}
                />
              ) : null}
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: Spacing.three,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.three,
  },
  list: {
    gap: Spacing.two,
    paddingBottom: Spacing.six,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.five,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.card,
    borderWidth: 1,
    gap: Spacing.one,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  deviceText: {
    flex: 1,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.pill,
  },
  badgeText: {
    fontFamily: FontFamily.semiBold,
  },
});
