import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl, WebRefreshButton } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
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

type StreakData = { selfUuid: string; streak: StreakInfo | null; board: StreakInfo[] | null };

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
  // Which tab the visible leaderboard belongs to; differs from `tab` while switching.
  const [boardTab, setBoardTab] = useState<LeaderboardTab | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const motivationVariant = useMemo(() => new Date().getDate() % 2, []);

  const fetchData = useCallback(
    async (activeTab: LeaderboardTab): Promise<StreakData> => {
      const myUuid = !isGuest && isLoggedIn ? ((await AuthService.getUserUUID()) ?? '') : '';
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
      const [streakData, board] = await Promise.all([streakPromise, boardPromise]);
      return { selfUuid: myUuid, streak: streakData, board };
    },
    [isGuest, isLoggedIn, paramUuid],
  );

  const apply = useCallback((data: StreakData, activeTab: LeaderboardTab) => {
    setSelfUuid(data.selfUuid);
    if (data.streak) setStreak(data.streak);
    if (data.board === null && !data.streak) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setLeaderboard(data.board ?? []);
    setBoardTab(activeTab);
  }, []);

  const reload = async (mode: 'retry' | 'refresh') => {
    if (mode === 'retry') {
      setLoading(true);
      setFailed(false);
    } else {
      setRefreshing(true);
    }
    try {
      apply(await fetchData(tab), tab);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchData(tab);
        if (active) apply(data, tab);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [apply, fetchData, tab]);

  const refreshControl = useRefreshControl(refreshing, () => reload('refresh'));

  const tier = getStreakTier(streak.currentStreak);
  const motivationKey = getStreakMotivationKey(streak.currentStreak, motivationVariant);
  const headerUsername = paramUsername || sessionUsername || '';
  const switching = boardTab !== null && boardTab !== tab;
  const shownTab = boardTab ?? tab;

  const header = (
    <View style={styles.headerBlock}>
      <ScreenHeader
        title={headerUsername ? `@${headerUsername}` : t('streak.title')}
        right={<WebRefreshButton refreshing={refreshing} onRefresh={() => reload('refresh')} />}
      />

      <Card style={styles.heroCard}>
        <Image source={STREAK_IMAGES[tier]} style={styles.heroImage} contentFit="contain" />
        <AppText variant="mediumHeader" style={styles.centerText}>
          {t(motivationKey)}
        </AppText>
        <View style={styles.statsRow}>
          <View style={[styles.statBox, { backgroundColor: palette.scnd }]}>
            <AppText variant="display">{streak.currentStreak}</AppText>
            <AppText variant="smallBody" tone="body">
              {t('streak.currentStreak')}
            </AppText>
          </View>
          <View style={[styles.statBox, { backgroundColor: palette.scnd }]}>
            <AppText variant="display">{streak.longestStreak}</AppText>
            <AppText variant="smallBody" tone="body">
              {t('streak.longestStreak')}
            </AppText>
          </View>
        </View>
      </Card>

      <View style={styles.boardHeader}>
        <AppText variant="mediumHeader">{t('streak.leaderboardTitle')}</AppText>
        {switching ? <ActivityIndicator color={palette.body} /> : null}
      </View>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'current', label: t('streak.tabCurrent') },
          { key: 'longest', label: t('streak.tabLongest') },
        ]}
      />
    </View>
  );

  const renderEmpty = () => {
    if (loading && boardTab === null) return <SkeletonList rows={5} />;
    if (failed) {
      return (
        <ErrorState message={t('streak.loadError')} retrying={loading} onRetry={() => reload('retry')} />
      );
    }
    return <EmptyState compact icon="leaderboard" title={t('streak.emptyLeaderboard')} />;
  };

  return (
    <Screen safeArea contentStyle={styles.screen}>
      <FlatList
        data={failed ? [] : leaderboard}
        keyExtractor={(item, index) => item.id || item.userUuid || `rank-${index}`}
        contentContainerStyle={styles.list}
        // Keep the old list visible but dimmed while the other tab loads.
        style={switching ? styles.dimmed : undefined}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty()}
        renderItem={({ item, index }) => {
          const isMe = Boolean(selfUuid && item.userUuid && item.userUuid === selfUuid);
          const displayName = item.username ?? item.userUuid?.slice(0, 8) ?? t('follows.defaultUser');
          const value = shownTab === 'current' ? item.currentStreak : item.longestStreak;
          const rank = index + 1;

          return (
            <ListRow
              title={`${item.username ? `@${item.username}` : displayName}${isMe ? ` · ${t('streak.youBadge')}` : ''}`}
              subtitle={t('streak.bestDays', { count: item.longestStreak })}
              style={isMe ? { borderColor: palette.borderStrong } : undefined}
              chevron={false}
              onPress={
                item.username
                  ? () => router.push(`/user/${encodeURIComponent(item.username!)}` as Href)
                  : undefined
              }
              leading={
                <View style={styles.leading}>
                  <View
                    style={[
                      styles.rankBadge,
                      {
                        backgroundColor: rank <= 3 ? palette.primaryButton : palette.scnd,
                      },
                    ]}>
                    <AppText
                      variant="smallBody"
                      style={[
                        styles.rankText,
                        { color: rank <= 3 ? palette.primaryButtonText : palette.header },
                      ]}>
                      {rank}
                    </AppText>
                  </View>
                  <Avatar size="sm" uri={profilePictureUrl(item.username || displayName)} name={displayName} />
                </View>
              }
              trailing={
                <AppText variant="mediumHeader">{t('streak.daysCount', { count: value })}</AppText>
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
  list: {
    flexGrow: 1,
    paddingBottom: Spacing.six,
    gap: Spacing.two,
  },
  dimmed: {
    opacity: 0.55,
  },
  headerBlock: {
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  heroCard: {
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
  boardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  leading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontFamily: FontFamily.semiBold,
  },
});
