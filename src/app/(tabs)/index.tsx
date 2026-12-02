import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QuestVote } from '@/components/quest/quest-vote';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/state-view';
import {
  EMPTY_REPORT,
  isReportReady,
  ReportReasonPicker,
  reportReasonText,
  type ReportDraft,
} from '@/components/ui/report-reason-picker';
import { useToast } from '@/components/ui/toast';
import { IconButton, Touchable } from '@/components/ui/touchable';
import { IconSize, MinTouch, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { QuestService, type QuestInfo, type UserInfo } from '@/lib/api/quest-service';
import { StreakService } from '@/lib/api/streak-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import { greetingKey, msUntilNextQuest, splitHoursMinutes } from '@/lib/quest-time';

type Segment = 'quest' | 'vote';

/** Half a card flip: the old quest turns away, the new one turns in. */
const FLIP_OUT_MS = 220;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Ticks once a minute: the countdown only shows hours and minutes. */
function useNextQuestCountdown() {
  const [ms, setMs] = useState(() => msUntilNextQuest());
  useEffect(() => {
    const id = setInterval(() => setMs(msUntilNextQuest()), 30_000);
    return () => clearInterval(id);
  }, []);
  return splitHoursMinutes(ms);
}

/** Streak pill next to the greeting; taps through to the streak screen. */
function StreakChip({ count }: { count: number }) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const active = count > 0;
  return (
    <Touchable
      haptic="light"
      accessibilityRole="link"
      accessibilityLabel={t('quest.streakA11y', { count })}
      onPress={() => router.push('/streak')}
      style={[
        styles.streakChip,
        { backgroundColor: palette.scnd, borderColor: palette.border, borderWidth: 1 },
      ]}>
      {/* Only the flame carries the accent; grey while the streak is at 0. */}
      <MaterialIcons
        name="local-fire-department"
        size={IconSize.md}
        color={active ? palette.accent : palette.body}
      />
      <AppText variant="bigBody" tone={active ? 'header' : 'body'}>
        {count}
      </AppText>
    </Touchable>
  );
}

function YourQuest() {
  const { username: sessionUsername, isGuest, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
  const toast = useToast();

  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [questInfo, setQuestInfo] = useState<QuestInfo | null>(null);
  const [remainingRerolls, setRemainingRerolls] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rerolling, setRerolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportDraft>(EMPTY_REPORT);
  const [reportLoading, setReportLoading] = useState(false);
  const [streak, setStreak] = useState<number | null>(null);
  const countdown = useNextQuestCountdown();
  // Today's quest video is already up: say so instead of inviting a reroll.
  const questDone = !isGuest && Boolean(questInfo?.completedToday);

  const load = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!opts?.soft) setLoading(true);
      setError(null);
      try {
        if (isGuest) {
          const guestQuest = await QuestService.fetchGuestQuest();
          setUserInfo(null);
          setQuestInfo(guestQuest);
          setRemainingRerolls(0);
          setStreak(null);
          if (!guestQuest) setError(t('quest.loadError'));
          return;
        }

        const uuid = (await AuthService.getUserUUID()) ?? '';
        const [user, quest, rerolls, myStreak] = await Promise.all([
          uuid ? QuestService.fetchUserData(uuid) : Promise.resolve(null),
          QuestService.fetchQuest(),
          QuestService.countRemainingRerolls(),
          // The streak is a nice-to-have here: a failure hides the chip, never the quest.
          StreakService.getMyStreak().catch(() => null),
        ]);
        setUserInfo(user);
        setQuestInfo(quest);
        setRemainingRerolls(rerolls);
        setStreak(myStreak ? myStreak.currentStreak : null);
        if (!quest) setError(t('quest.loadError'));
      } catch {
        setError(t('quest.loadError'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isGuest, t],
  );

  // Reload when returning from camera/upload so quest completion state is fresh
  useFocusEffect(
    useCallback(() => {
      load({ soft: true });
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    load({ soft: true });
  };
  const refreshControl = useRefreshControl(refreshing, refresh);

  // Card flip for rerolls (degrees around Y). Reduced motion: no flip, just swap.
  const reduceMotion = useReducedMotion();
  const flip = useSharedValue(0);
  const cardAnimStyle = useAnimatedStyle(() => {
    const turned = Math.min(1, Math.abs(flip.value) / 90);
    return {
      opacity: interpolate(turned, [0, 1], [1, 0.15]),
      transform: [
        { perspective: 900 },
        { rotateY: `${flip.value}deg` },
        { scale: interpolate(turned, [0, 1], [1, 0.94]) },
      ],
    };
  });

  const onReroll = async () => {
    if (!requireAuth(t('guest.reasonReroll'))) return;
    if (rerolling || remainingRerolls <= 0) return;
    setRerolling(true);
    haptic('light');
    if (!reduceMotion) {
      flip.set(withTiming(90, { duration: FLIP_OUT_MS, easing: Easing.in(Easing.cubic) }));
    }
    try {
      const [ok] = await Promise.all([
        QuestService.rerollQuest(),
        reduceMotion ? Promise.resolve() : wait(FLIP_OUT_MS),
      ]);
      if (ok) {
        await load({ soft: true });
        haptic('success');
        if (!reduceMotion) {
          flip.set(withSequence(
            withTiming(-90, { duration: 0 }),
            withSpring(0, { damping: 15, stiffness: 160, mass: 0.8 }),
          ));
        }
      } else {
        haptic('error');
        flip.set(withSpring(0, { damping: 15, stiffness: 160 }));
        toast.error(t('quest.rerollError'));
      }
    } catch {
      flip.set(withSpring(0, { damping: 15, stiffness: 160 }));
      toast.error(t('quest.rerollError'));
    } finally {
      setRerolling(false);
    }
  };

  const onReport = async () => {
    if (!requireAuth(t('guest.reasonReportQuest'))) return;
    const questUuid = questInfo?.uuid;
    if (!questUuid || !isReportReady(reportReason)) return;
    setReportLoading(true);
    try {
      const ok = await QuestService.reportQuest(questUuid, reportReasonText(reportReason));
      if (ok) {
        toast.success(t('quest.reportSuccess'));
        setReportReason(EMPTY_REPORT);
        setReportOpen(false);
      } else {
        toast.error(t('quest.reportError'));
      }
    } finally {
      setReportLoading(false);
    }
  };

  const startQuest = () => {
    if (!requireAuth(t('guest.reasonStartQuest'))) return;
    const questUuid = (questInfo?.uuid ?? '').trim();
    if (!questInfo || !questUuid || questUuid === 'NONE') {
      toast.error(t('quest.missingIdToast'));
      return;
    }
    router.push({
      pathname: '/camera',
      params: {
        questUuid,
        questTitle: questInfo.title ?? '',
        questDescription: questInfo.description ?? '',
      },
    });
  };

  // Guests get the greeting alone; "Good morning, Guest!" reads like a form letter.
  const displayName = isGuest ? null : userInfo?.username ?? sessionUsername ?? null;

  const renderQuestCard = () => {
    if (loading && !questInfo) {
      return (
        <Card style={styles.questCard} accessibilityLabel={t('quest.loading')}>
          <Skeleton width="40%" height={12} />
          <Skeleton width="75%" height={24} />
          <Skeleton width="100%" height={16} />
          <Skeleton width="90%" height={16} />
        </Card>
      );
    }
    if (!questInfo) {
      return (
        <Card style={[styles.questCard, styles.emptyBox]}>
          <MaterialIcons
            name={error ? 'cloud-off' : 'hourglass-empty'}
            size={IconSize.xl}
            color={palette.body}
          />
          <AppText variant="mediumHeader" style={styles.centerText}>
            {error ?? t('quest.noQuest')}
          </AppText>
          <AppText variant="normalBody" tone="body" style={styles.centerText}>
            {t('quest.noQuestHint')}
          </AppText>
          <Button
            label={t('common.retry')}
            variant="outline"
            size="small"
            icon="refresh"
            fullWidth={false}
            loading={loading}
            onPress={() => load()}
          />
        </Card>
      );
    }
    return (
      <Card style={styles.questCard}>
        <View style={styles.cardHeader}>
          {/* The segment above already says "Your quest"; the eyebrow says how long it lasts. */}
          <View style={styles.cardEyebrow}>
            <MaterialIcons
              name={questDone ? 'check-circle' : 'schedule'}
              size={IconSize.sm}
              color={palette.body}
            />
            <AppText variant="smallBody" tone="body">
              {questDone
                ? t('quest.nextQuestIn', countdown)
                : t('quest.endsIn', countdown)}
            </AppText>
          </View>
          <IconButton
            icon="more-horiz"
            size={IconSize.md}
            color={palette.body}
            accessibilityLabel={t('quest.menuLabel')}
            onPress={() => setMenuOpen(true)}
            style={styles.menuBtn}
          />
        </View>
        <AppText variant="bigHeader">{questInfo.title ?? t('quest.noQuest')}</AppText>
        <AppText variant="bigBody" tone="body">
          {questInfo.description ?? t('quest.noQuestHint')}
        </AppText>
        {questDone ? (
          <View style={[styles.doneBadge, { backgroundColor: palette.success }]}>
            <MaterialIcons name="check-circle" size={IconSize.sm} color={palette.onSemanticButton} />
            <AppText variant="smallBody" style={{ color: palette.onSemanticButton }}>
              {t('quest.doneToday')}
            </AppText>
          </View>
        ) : null}
      </Card>
    );
  };

  return (
    <Screen scroll safeArea={false} contentStyle={styles.questScreen} refreshControl={refreshControl}>
      <View style={styles.greetingRow}>
        <View style={styles.greetingText}>
          {isGuest ? (
            <AppText variant="display" numberOfLines={1}>
              {t(greetingKey())}!
            </AppText>
          ) : (
            <>
              <AppText variant="normalBody" tone="body">
                {t(greetingKey())}
              </AppText>
              {displayName ? (
                <AppText variant="display" numberOfLines={1}>
                  {displayName}!
                </AppText>
              ) : (
                <Skeleton width={180} height={36} />
              )}
            </>
          )}
        </View>
        {streak !== null ? <StreakChip count={streak} /> : null}
      </View>

      {isGuest ? (
        <Card padding={Spacing.three}>
          <AppText variant="smallBody" tone="body">
            {t('guest.previewBanner')}
          </AppText>
        </Card>
      ) : null}

      <Animated.View style={cardAnimStyle}>{renderQuestCard()}</Animated.View>

      {error && questInfo ? (
        <AppText variant="smallBody" tone="danger">
          {error}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button
          label={questDone ? t('quest.postAnother') : t('quest.startQuest')}
          variant={questDone ? 'outline' : 'primary'}
          icon="add-a-photo"
          disabled={!questInfo}
          onPress={startQuest}
        />
        {questDone ? (
          // The streak counts once per day (streak-service ignores repeats), so say extra posts are a bonus.
          <AppText variant="smallBody" tone="body" style={styles.centerText}>
            {t('quest.postAnotherHint')}
          </AppText>
        ) : null}
        {remainingRerolls > 0 && !questDone ? (
          <Button
            label={t('quest.rerollLabel', { count: remainingRerolls })}
            variant="subtle"
            size="medium"
            icon="casino"
            loading={rerolling}
            disabled={loading || !questInfo}
            onPress={onReroll}
          />
        ) : null}
      </View>

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <ListRow
          title={t('quest.reportQuest')}
          icon="flag"
          destructive
          chevron={false}
          onPress={() => {
            setMenuOpen(false);
            if (!requireAuth(t('guest.reasonReportQuest'))) return;
            setReportOpen(true);
          }}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          onPress={() => setMenuOpen(false)}
        />
      </Sheet>

      <Sheet
        visible={reportOpen}
        onClose={() => !reportLoading && setReportOpen(false)}
        dismissible={!reportLoading}
        title={t('quest.reportTitle')}
        description={t('quest.reportPrompt')}>
        <ReportReasonPicker
          value={reportReason}
          onChange={setReportReason}
          disabled={reportLoading}
        />
        <Button
          label={t('quest.submitReport')}
          variant="danger"
          loading={reportLoading}
          disabled={!isReportReady(reportReason)}
          onPress={onReport}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={reportLoading}
          onPress={() => setReportOpen(false)}
        />
      </Sheet>
    </Screen>
  );
}

export default function QuestScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const [segment, setSegment] = useState<Segment>('quest');
  // Mount the vote list on first visit, then keep both mounted so switching
  // segments doesn't refetch or lose scroll position.
  const [voteVisited, setVoteVisited] = useState(false);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.base }]} edges={['top']}>
      {/* Flutter QuestTab showed the wordmark centered in the app bar. */}
      <View style={styles.brandBar}>
        <BrandLogo height={22} style={styles.brandLogo} />
      </View>
      <View style={styles.segmentWrap}>
        <SegmentedControl
          value={segment}
          onChange={(next) => {
            if (next === 'vote') setVoteVisited(true);
            setSegment(next);
          }}
          options={[
            { key: 'quest', label: t('quest.tabYourQuest') },
            { key: 'vote', label: t('quest.tabQuestVote') },
          ]}
        />
      </View>
      <View style={[styles.pane, segment !== 'quest' && styles.hidden]}>
        <YourQuest />
      </View>
      {voteVisited ? (
        <View style={[styles.pane, segment !== 'vote' && styles.hidden]}>
          <QuestVote />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  brandBar: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  brandLogo: {
    alignSelf: 'center',
  },
  segmentWrap: {
    paddingHorizontal: Spacing.four,
    marginBottom: Spacing.two,
  },
  pane: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  questScreen: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  greetingText: {
    flex: 1,
    gap: Spacing.one,
  },
  questCard: {
    gap: Spacing.three,
    padding: Spacing.four,
    minHeight: 160,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  menuBtn: {
    marginRight: -Spacing.three,
    marginVertical: -Spacing.two,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    borderRadius: Radius.pill,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two + Spacing.one,
  },
  actions: {
    gap: Spacing.two,
  },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: MinTouch,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    marginTop: Spacing.two,
  },
});
