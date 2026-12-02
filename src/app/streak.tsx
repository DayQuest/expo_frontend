import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  getStreakMotivationKey,
  getStreakTier,
  StreakService,
  type StreakInfo,
} from '@/lib/api/streak-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

type LeaderboardTab = 'current' | 'longest';

const STREAK_IMAGES: Record<0 | 1 | 2 | 3, ImageSourcePropType> = {
  0: require('@/assets/images/streak/streak0.png'),
  1: require('@/assets/images/streak/streak1.png'),
  2: require('@/assets/images/streak/streak2.png'),
  3: require('@/assets/images/streak/streak3.png'),
};

export default function StreakScreen() {
  const { isGuest, isLoggedIn, username: sessionUsername } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const params = useLocalSearchParams<{ uuid?: string; username?: string }>();
  const paramUuid = firstParam(params.uuid);
  const paramUsername = firstParam(params.username);

  const [tab, setTab] = useState<LeaderboardTab>('current');
  const [selfUuid, setSelfUuid] = useState<string>('');
  const [streak, setStreak] = useState<StreakInfo>({ currentStreak: 0, longestStreak: 0 });
  const [leaderboard, setLeaderboard] = useState<StreakInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const motivationVariant = useMemo(() => new Date().getDate() % 2, []);

  const load = useCallback(
    async (activeTab: LeaderboardTab) => {
      try {
        const myUuid = !isGuest && isLoggedIn ? ((await AuthService.getUserUUID()) ?? '') : '';
        setSelfUuid(myUuid);

        const targetUuid = paramUuid || myUuid;
        const streakPromise = targetUuid
          ? StreakService.getUserStreak(targetUuid)
          : !isGuest && isLoggedIn
            ? StreakService.getMyStreak()
            : Promise.resolve({ currentStreak: 0, longestStreak: 0 });

        const boardPromise =
          activeTab === 'current'
            ? StreakService.getLeaderboard(0, 20)
            : StreakService.getLongestLeaderboard(0, 20);

        const [streakData, boardData] = await Promise.all([streakPromise, boardPromise]);

        if (streakData) {
          setStreak(streakData);
        }
        if (boardData === null && !streakData) {
          setError(t('streak.loadError'));
        } else {
          setError(null);
          setLeaderboard(boardData ?? []);
        }
      } catch {
        setError(t('streak.loadError'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isGuest, isLoggedIn, paramUuid, t],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const myUuid = !isGuest && isLoggedIn ? ((await AuthService.getUserUUID()) ?? '') : '';
        if (!active) return;
        setSelfUuid(myUuid);

        const targetUuid = paramUuid || myUuid;
        const streakPromise = targetUuid
          ? StreakService.getUserStreak(targetUuid)
          : !isGuest && isLoggedIn
            ? StreakService.getMyStreak()
            : Promise.resolve({ currentStreak: 0, longestStreak: 0 });

        const boardPromise =
          tab === 'current'
            ? StreakService.getLeaderboard(0, 20)
            : StreakService.getLongestLeaderboard(0, 20);

        const [streakData, boardData] = await Promise.all([streakPromise, boardPromise]);
        if (!active) return;

        if (streakData) {
          setStreak(streakData);
        }
        if (boardData === null && !streakData) {
          setError(t('streak.loadError'));
        } else {
          setError(null);
          setLeaderboard(boardData ?? []);
        }
      } catch {
        if (active) setError(t('streak.loadError'));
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
  }, [isGuest, isLoggedIn, paramUuid, t, tab]);

  const tier = getStreakTier(streak.currentStreak);
  const motivationKey = getStreakMotivationKey(streak.currentStreak, motivationVariant);
  const headerUsername = paramUsername || sessionUsername || '';

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />

      <FlatList
        data={leaderboard}
        keyExtractor={(item, index) => item.id || item.userUuid || `rank-${index}`}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(tab);
            }}
            tintColor={palette.header}
            colors={[palette.header]}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <AppText variant="bigHeader">
              {headerUsername ? `@${headerUsername}` : t('streak.title')}
            </AppText>

            <View style={[styles.heroCard, { backgroundColor: palette.prim }]}>
              <Image source={STREAK_IMAGES[tier]} style={styles.heroImage} contentFit="contain" />
              <AppText variant="mediumHeader" style={styles.centerText}>
                {t(motivationKey)}
              </AppText>
              <View style={styles.statsRow}>
                <View style={[styles.statBox, { backgroundColor: palette.scnd }]}>
                  <AppText variant="largeHeader">{streak.currentStreak}</AppText>
                  <AppText variant="smallBody" tone="body">
                    {t('streak.currentStreak')}
                  </AppText>
                </View>
                <View style={[styles.statBox, { backgroundColor: palette.scnd }]}>
                  <AppText variant="largeHeader">{streak.longestStreak}</AppText>
                  <AppText variant="smallBody" tone="body">
                    {t('streak.longestStreak')}
                  </AppText>
                </View>
              </View>
            </View>

            <AppText variant="mediumHeader">{t('streak.leaderboardTitle')}</AppText>

            <View style={[styles.tabs, { backgroundColor: palette.prim }]}>
              <Pressable
                onPress={() => {
                  if (tab !== 'current') {
                    setLoading(true);
                    setTab('current');
                  }
                }}
                style={[styles.tab, tab === 'current' && { backgroundColor: palette.scnd }]}>
                <AppText variant="smallBody" tone={tab === 'current' ? 'header' : 'body'}>
                  {t('streak.tabCurrent')}
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (tab !== 'longest') {
                    setLoading(true);
                    setTab('longest');
                  }
                }}
                style={[styles.tab, tab === 'longest' && { backgroundColor: palette.scnd }]}>
                <AppText variant="smallBody" tone={tab === 'longest' ? 'header' : 'body'}>
                  {t('streak.tabLongest')}
                </AppText>
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <AppText variant="smallBody" tone="danger">
                  {error}
                </AppText>
                <Button
                  label={t('common.retry')}
                  size="small"
                  fullWidth={false}
                  onPress={() => void load(tab)}
                />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={palette.header} />
            </View>
          ) : (
            <AppText variant="normalBody" tone="body" style={styles.empty}>
              {t('streak.emptyLeaderboard')}
            </AppText>
          )
        }
        renderItem={({ item, index }) => {
          const isMe = Boolean(selfUuid && item.userUuid && item.userUuid === selfUuid);
          const displayName = item.username ?? item.userUuid?.slice(0, 8) ?? t('follows.defaultUser');
          const value = tab === 'current' ? item.currentStreak : item.longestStreak;

          return (
            <Pressable
              style={[styles.row, { backgroundColor: palette.prim }]}
              onPress={() => {
                if (!item.username) return;
                router.push(`/user/${encodeURIComponent(item.username)}` as Href);
              }}>
              <View style={[styles.rankBadge, { backgroundColor: palette.scnd }]}>
                <AppText variant="smallBody">#{index + 1}</AppText>
              </View>
              <Image
                source={{ uri: profilePictureUrl(item.username || displayName) }}
                style={[styles.avatar, { backgroundColor: palette.scnd }]}
                contentFit="cover"
              />
              <View style={styles.rowInfo}>
                <AppText variant="bigBody">
                  {item.username ? `@${item.username}` : displayName}
                  {isMe ? ` · ${t('streak.youBadge')}` : ''}
                </AppText>
                <AppText variant="smallBody" tone="body">
                  {t('streak.bestDays', { count: item.longestStreak })}
                </AppText>
              </View>
              <AppText variant="mediumHeader">{t('streak.daysCount', { count: value })}</AppText>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: Spacing.three,
    paddingBottom: 0,
  },
  list: {
    paddingBottom: Spacing.six,
    gap: Spacing.two,
  },
  headerBlock: {
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  heroCard: {
    borderRadius: Radius.card,
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.three,
  },
  heroImage: {
    width: 140,
    height: 140,
  },
  centerText: {
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    width: '100%',
  },
  statBox: {
    flex: 1,
    borderRadius: Radius.field,
    padding: Spacing.three,
    alignItems: 'center',
    gap: Spacing.one,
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
  errorBox: {
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  center: {
    paddingVertical: Spacing.five,
    alignItems: 'center',
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  rankBadge: {
    minWidth: 34,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  rowInfo: {
    flex: 1,
    gap: Spacing.half,
  },
});
