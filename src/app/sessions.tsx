import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { useToast } from '@/components/ui/toast';
import { FontFamily, IconSize, Radius, Spacing } from '@/constants/theme';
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

/** Rough device icon from the user-agent-ish device string. */
function deviceIcon(info?: string | null): 'smartphone' | 'laptop' | 'devices' {
  const s = (info ?? '').toLowerCase();
  if (/iphone|android|mobile|ios/.test(s)) return 'smartphone';
  if (/mac|windows|linux|chrome|firefox|safari|web/.test(s)) return 'laptop';
  return 'devices';
}

export default function SessionsScreen() {
  const { palette } = useTheme();
  const { t, language } = useI18n();
  const { isLoggedIn } = useAuth();
  const toast = useToast();

  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [loading, setLoading] = useState(isLoggedIn);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const result = await AuthService.listSessions();
      if (result === null) setFailed(true);
      else setSessions(result);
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
        const result = await AuthService.listSessions();
        if (!active) return;
        if (result === null) setFailed(true);
        else setSessions(result);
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

  const onRevoke = async (session: UserSessionInfo) => {
    if (busyId || revokingAll) return;
    setBusyId(session.id);
    try {
      const ok = await AuthService.revokeSession(session.id);
      if (!ok) {
        toast.error(t('sessions.revokeError'));
        return;
      }
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
      toast.success(t('sessions.revokeSuccess'));
    } finally {
      setBusyId(null);
    }
  };

  const onRevokeAllOthers = async () => {
    if (busyId || revokingAll) return;
    setRevokingAll(true);
    try {
      const result = await AuthService.revokeAllOtherSessions();
      if (!result.ok) {
        toast.error(t('sessions.revokeError'));
        return;
      }
      setSessions((prev) => prev.filter((item) => item.current));
      toast.success(t('sessions.revokeAllSuccess', { count: result.revokedCount }));
    } finally {
      setRevokingAll(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <Screen safeArea contentStyle={styles.screen}>
        <ScreenHeader title={t('sessions.title')} />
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

  const hasOtherSessions = sessions.some((item) => !item.current);
  // Current device first.
  const ordered = [...sessions].sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current)));

  const renderEmpty = () => {
    if (loading) return <SkeletonList rows={3} />;
    if (failed) {
      return <ErrorState message={t('sessions.loadError')} retrying={loading} onRetry={load} />;
    }
    return <EmptyState icon="devices" title={t('sessions.empty')} />;
  };

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <FlatList
        data={loading || failed ? [] : ordered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={<ScreenHeader title={t('sessions.title')} subtitle={t('sessions.subtitle')} />}
        ListHeaderComponentStyle={styles.header}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={
          hasOtherSessions && !loading && !failed ? (
            <Button
              label={t('sessions.revokeAllOthers')}
              icon="logout"
              variant="danger"
              size="medium"
              loading={revokingAll}
              disabled={Boolean(busyId)}
              onPress={() => void onRevokeAllOthers()}
              style={styles.revokeAll}
            />
          ) : null
        }
        renderItem={({ item }) => (
          <Card
            padding={Spacing.three}
            style={item.current ? { borderColor: palette.borderStrong } : undefined}>
            <View style={styles.cardHeader}>
              <View style={[styles.deviceIcon, { backgroundColor: palette.scnd }]}>
                <MaterialIcons name={deviceIcon(item.deviceInfo)} size={IconSize.md} color={palette.header} />
              </View>
              <AppText variant="bigBody" numberOfLines={2} style={styles.deviceText}>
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

            <View style={styles.meta}>
              {item.ipAddress ? (
                <AppText variant="smallBody" tone="body">
                  {t('sessions.ipLabel', { ip: item.ipAddress })}
                </AppText>
              ) : null}
              <AppText variant="smallBody" tone="body">
                {t('sessions.createdAt', { date: formatSessionDate(item.createdAt, language) })}
              </AppText>
              <AppText variant="smallBody" tone="body">
                {t('sessions.lastUsedAt', { date: formatSessionDate(item.lastUsedAt, language) })}
              </AppText>
            </View>

            {!item.current ? (
              <Button
                label={t('sessions.revoke')}
                variant="outline"
                size="small"
                fullWidth={false}
                loading={busyId === item.id}
                disabled={revokingAll}
                onPress={() => void onRevoke(item)}
                style={styles.revoke}
              />
            ) : null}
          </Card>
        )}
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + Spacing.one,
  },
  deviceIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceText: {
    flex: 1,
  },
  meta: {
    gap: Spacing.half,
    paddingLeft: 36 + Spacing.two + Spacing.one,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.pill,
  },
  badgeText: {
    fontFamily: FontFamily.semiBold,
  },
  revoke: {
    alignSelf: 'flex-start',
    marginLeft: 36 + Spacing.two + Spacing.one,
  },
  revokeAll: {
    marginTop: Spacing.three,
  },
});
