import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QuestVote } from '@/components/quest/quest-vote';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  QuestService,
  type QuestInfo,
  type UserInfo,
} from '@/lib/api/quest-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n, type TranslationKey } from '@/lib/i18n';

type Segment = 'quest' | 'vote';

function getGreetingKey(): TranslationKey {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 15) return 'quest.greetingMorning';
  if (hour >= 15 && hour < 21) return 'quest.greetingAfternoon';
  return 'quest.greetingEvening';
}

function SegmentControl({
  value,
  onChange,
}: {
  value: Segment;
  onChange: (value: Segment) => void;
}) {
  const { palette } = useTheme();
  const { t } = useI18n();

  return (
    <View style={[styles.segments, { backgroundColor: palette.scnd }]}>
      {(
        [
          { key: 'quest', label: t('quest.tabYourQuest') },
          { key: 'vote', label: t('quest.tabQuestVote') },
        ] as const
      ).map((item) => {
        const active = value === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            style={[
              styles.segment,
              active && { backgroundColor: palette.prim },
            ]}>
            <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function YourQuest() {
  const { username: sessionUsername, isGuest, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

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
  const [toast, setToast] = useState<string | null>(null);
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

  const onReroll = async () => {
    if (!requireAuth(t('guest.reasonReroll'))) return;
    if (rerolling || remainingRerolls <= 0) return;
    setRerolling(true);
    setToast(null);
    try {
      const ok = await QuestService.rerollQuest();
      if (ok) await load({ soft: true });
      else setError(t('quest.rerollError'));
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
        setToast(t('quest.reportSuccess'));
        setReportReason('');
        setReportOpen(false);
      } else {
        setToast(t('quest.reportError'));
      }
    } finally {
      setReportLoading(false);
    }
  };

  const startQuest = () => {
    if (!requireAuth(t('guest.reasonStartQuest'))) return;
    const questUuid = (questInfo?.uuid ?? '').trim();
    if (!questInfo || !questUuid || questUuid === 'NONE') {
      setToast(t('quest.missingIdToast'));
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
    : userInfo?.username ?? sessionUsername ?? (loading ? '…' : t('common.unknown'));

  return (
    <Screen
      scroll
      safeArea={false}
      contentStyle={styles.questScreen}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load({ soft: true });
          }}
          tintColor={palette.header}
          colors={[palette.header]}
        />
      }>
      <AppText variant="normalBody" tone="body" style={styles.greeting}>
        {t(getGreetingKey())}
      </AppText>
      <AppText variant="display" style={styles.name}>
        {displayName}!
      </AppText>

      {isGuest ? (
        <View
          style={[
            styles.guestBanner,
            { backgroundColor: palette.prim, borderColor: palette.border },
          ]}>
          <AppText variant="smallBody" tone="body">
            {t('guest.previewBanner')}
          </AppText>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.prim }]}>
        {loading && !questInfo ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={palette.header} />
            <AppText variant="normalBody" tone="body">
              {t('quest.loading')}
            </AppText>
          </View>
        ) : !questInfo ? (
          // One clear failure state inside the card (was: "No quest" card
          // plus a separate red error line underneath saying the same thing).
          <View style={styles.emptyBox}>
            <MaterialIcons
              name={error ? 'cloud-off' : 'hourglass-empty'}
              size={32}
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
              variant="subtle"
              size="small"
              icon="refresh"
              fullWidth={false}
              onPress={() => load()}
            />
          </View>
        ) : (
          <>
            <View style={styles.cardHeader}>
              <AppText variant="mediumHeader" style={styles.cardTitle}>
                {questInfo?.title ?? t('quest.noQuest')}
              </AppText>
              {questInfo ? (
                <Pressable
                  onPress={() => setMenuOpen(true)}
                  hitSlop={12}
                  accessibilityLabel={t('quest.menuLabel')}>
                  <MaterialIcons name="more-horiz" size={22} color={palette.body} />
                </Pressable>
              ) : null}
            </View>
            <AppText variant="bigBody" tone="body">
              {questInfo?.description ?? t('quest.noQuestHint')}
            </AppText>
          </>
        )}
      </View>

      {error && questInfo ? (
        <AppText variant="smallBody" tone="danger">
          {error}
        </AppText>
      ) : null}
      {toast ? (
        <AppText variant="smallBody" tone="success">
          {toast}
        </AppText>
      ) : null}

      {questDone ? (
        <View style={[styles.doneBadge, { borderColor: palette.success }]}>
          <MaterialIcons name="check-circle" size={20} color={palette.success} />
          <AppText variant="normalBody" tone="success">
            {t('quest.doneToday')}
          </AppText>
        </View>
      ) : null}

      {remainingRerolls > 0 && !questDone ? (
        <Button
          label={t('quest.rerollLabel', { count: remainingRerolls })}
          variant="outline"
          size="medium"
          loading={rerolling}
          disabled={loading || !questInfo}
          onPress={onReroll}
          fullWidth={false}
          style={styles.reroll}
        />
      ) : null}

      <Button
        label={questDone ? t('quest.postAnother') : t('quest.startQuest')}
        variant={questDone ? 'outline' : 'primary'}
        icon="add-a-photo"
        disabled={!questInfo}
        onPress={startQuest}
      />

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}>
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: palette.backdrop }]}
          onPress={() => setMenuOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            <View style={[styles.sheetHandle, { backgroundColor: palette.body }]} />
            <Button
              label={t('quest.reportQuest')}
              variant="subtle"
              icon="report"
              onPress={() => {
                setMenuOpen(false);
                if (!requireAuth(t('guest.reasonReportQuest'))) return;
                setReportOpen(true);
              }}
            />
            <Button
              label={t('common.cancel')}
              variant="outline"
              size="medium"
              onPress={() => setMenuOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={reportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReportOpen(false)}>
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: palette.backdrop }]}
          onPress={() => setReportOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">{t('quest.reportTitle')}</AppText>
            <AppText variant="normalBody" tone="body">
              {t('quest.reportPrompt')}
            </AppText>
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
              variant="outline"
              size="medium"
              onPress={() => setReportOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

export default function QuestScreen() {
  const { palette } = useTheme();
  const [segment, setSegment] = useState<Segment>('quest');

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.base }]} edges={['top']}>
      {/* Flutter QuestTab showed the wordmark centered in the app bar. */}
      <View style={styles.brandBar}>
        <BrandLogo height={22} style={styles.brandLogo} />
      </View>
      <View style={styles.segmentWrap}>
        <SegmentControl value={segment} onChange={setSegment} />
      </View>
      {segment === 'quest' ? <YourQuest /> : <QuestVote />}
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
  segments: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    padding: Spacing.one,
    gap: Spacing.one,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  questScreen: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  greeting: {
    textAlign: 'center',
  },
  name: {
    textAlign: 'center',
    marginBottom: Spacing.three,
  },
  guestBanner: {
    borderRadius: Radius.card,
    borderWidth: 1,
    padding: Spacing.three,
  },
  card: {
    borderRadius: Radius.card,
    padding: Spacing.four,
    gap: Spacing.two,
    minHeight: 140,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardTitle: {
    flex: 1,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  centerText: {
    textAlign: 'center',
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.four,
  },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.field,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  reroll: {
    alignSelf: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: Spacing.one,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
