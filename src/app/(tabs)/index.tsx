import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QuestVote } from '@/components/quest/quest-vote';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { useRefreshControl, WebRefreshButton } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { IconButton } from '@/components/ui/touchable';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { QuestService, type QuestInfo, type UserInfo } from '@/lib/api/quest-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { haptic } from '@/lib/haptics';
import { useI18n, type TranslationKey } from '@/lib/i18n';

type Segment = 'quest' | 'vote';

function getGreetingKey(): TranslationKey {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 15) return 'quest.greetingMorning';
  if (hour >= 15 && hour < 21) return 'quest.greetingAfternoon';
  return 'quest.greetingEvening';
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
  const [reportReason, setReportReason] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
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
          if (!guestQuest) setError(t('quest.loadError'));
          return;
        }

        const uuid = (await AuthService.getUserUUID()) ?? '';
        const [user, quest, rerolls] = await Promise.all([
          uuid ? QuestService.fetchUserData(uuid) : Promise.resolve(null),
          QuestService.fetchQuest(),
          QuestService.countRemainingRerolls(),
        ]);
        setUserInfo(user);
        setQuestInfo(quest);
        setRemainingRerolls(rerolls);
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

  const onReroll = async () => {
    if (!requireAuth(t('guest.reasonReroll'))) return;
    if (rerolling || remainingRerolls <= 0) return;
    setRerolling(true);
    try {
      const ok = await QuestService.rerollQuest();
      if (ok) {
        haptic('success');
        await load({ soft: true });
      } else {
        toast.error(t('quest.rerollError'));
      }
    } finally {
      setRerolling(false);
    }
  };

  const onReport = async () => {
    if (!requireAuth(t('guest.reasonReportQuest'))) return;
    const questUuid = questInfo?.uuid;
    if (!questUuid || !reportReason.trim()) return;
    setReportLoading(true);
    try {
      const ok = await QuestService.reportQuest(questUuid, reportReason.trim());
      if (ok) {
        toast.success(t('quest.reportSuccess'));
        setReportReason('');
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

  const displayName = isGuest
    ? t('guest.greetingName')
    : userInfo?.username ?? sessionUsername ?? null;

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
          <View style={styles.cardEyebrow}>
            <MaterialIcons name="flag" size={IconSize.sm} color={palette.body} />
            <AppText variant="smallBody" tone="body">
              {t('quest.tabYourQuest')}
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
          <AppText variant="normalBody" tone="body">
            {t(getGreetingKey())}
          </AppText>
          {displayName ? (
            <AppText variant="display" numberOfLines={1}>
              {displayName}!
            </AppText>
          ) : (
            <Skeleton width={180} height={36} />
          )}
        </View>
        <WebRefreshButton refreshing={refreshing} onRefresh={refresh} />
      </View>

      {isGuest ? (
        <Card padding={Spacing.three}>
          <AppText variant="smallBody" tone="body">
            {t('guest.previewBanner')}
          </AppText>
        </Card>
      ) : null}

      {renderQuestCard()}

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
        <TextField
          label={t('quest.reportReasonLabel')}
          value={reportReason}
          onChangeText={setReportReason}
          editable={!reportLoading}
          multiline
          style={styles.reportInput}
        />
        <Button
          label={t('quest.submitReport')}
          variant="danger"
          loading={reportLoading}
          disabled={!reportReason.trim()}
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
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
