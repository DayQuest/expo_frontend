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
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import {
  QuestService,
  type QuestInfo,
  type UserInfo,
} from '@/lib/api/quest-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';

type Segment = 'quest' | 'vote';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 15) return 'Good morning';
  if (hour >= 15 && hour < 21) return 'Good afternoon';
  return 'Good evening';
}

function SegmentControl({
  value,
  onChange,
}: {
  value: Segment;
  onChange: (value: Segment) => void;
}) {
  return (
    <View style={styles.segments}>
      {(
        [
          { key: 'quest', label: 'Your Quest' },
          { key: 'vote', label: 'Quest Vote' },
        ] as const
      ).map((item) => {
        const active = value === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            style={[styles.segment, active && styles.segmentActive]}>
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
  const { username: sessionUsername } = useAuth();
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

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    if (!opts?.soft) setLoading(true);
    setError(null);
    try {
      const uuid = (await AuthService.getUserUUID()) ?? '';
      const [user, quest, rerolls] = await Promise.all([
        uuid ? QuestService.fetchUserData(uuid) : Promise.resolve(null),
        QuestService.fetchQuest(),
        QuestService.countRemainingRerolls(),
      ]);
      setUserInfo(user);
      setQuestInfo(quest);
      setRemainingRerolls(rerolls);
      if (!quest) setError('Could not load today’s quest.');
    } catch {
      setError('Could not load today’s quest.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload when returning from camera/upload so quest completion state is fresh
  useFocusEffect(
    useCallback(() => {
      load({ soft: true });
    }, [load]),
  );

  const onReroll = async () => {
    if (rerolling || remainingRerolls <= 0) return;
    setRerolling(true);
    setToast(null);
    try {
      const ok = await QuestService.rerollQuest();
      if (ok) await load({ soft: true });
      else setError('Reroll failed. Try again later.');
    } finally {
      setRerolling(false);
    }
  };

  const onReport = async () => {
    const questUuid = questInfo?.uuid;
    if (!questUuid || !reportReason.trim()) return;
    setReportLoading(true);
    try {
      const ok = await QuestService.reportQuest(questUuid, reportReason.trim());
      if (ok) {
        setToast('Quest reported.');
        setReportReason('');
        setReportOpen(false);
      } else {
        setToast('Could not report quest.');
      }
    } finally {
      setReportLoading(false);
    }
  };

  const startQuest = () => {
    const questUuid = (questInfo?.uuid ?? '').trim();
    if (!questInfo || !questUuid || questUuid === 'NONE') {
      setToast('Quest id missing — pull to refresh and try again.');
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

  const displayName =
    userInfo?.username ?? sessionUsername ?? (loading ? '…' : 'Unknown');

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
          tintColor={Palette.header}
          colors={[Palette.header]}
        />
      }>
      <AppText variant="normalBody" tone="body" style={styles.greeting}>
        {getGreeting()}
      </AppText>
      <AppText variant="display" style={styles.name}>
        {displayName}!
      </AppText>

      <View style={styles.card}>
        {loading && !questInfo ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={Palette.header} />
            <AppText variant="normalBody" tone="body">
              Loading quest…
            </AppText>
          </View>
        ) : (
          <>
            <View style={styles.cardHeader}>
              <AppText variant="mediumHeader" style={styles.cardTitle}>
                {questInfo?.title ?? 'No quest'}
              </AppText>
              {questInfo ? (
                <Pressable
                  onPress={() => setMenuOpen(true)}
                  hitSlop={12}
                  accessibilityLabel="Quest menu">
                  <MaterialIcons name="more-horiz" size={22} color={Palette.body} />
                </Pressable>
              ) : null}
            </View>
            <AppText variant="bigBody" tone="body">
              {questInfo?.description ?? 'Pull to refresh or try again later.'}
            </AppText>
          </>
        )}
      </View>

      {error ? (
        <AppText variant="smallBody" style={styles.error}>
          {error}
        </AppText>
      ) : null}
      {toast ? (
        <AppText variant="smallBody" style={styles.info}>
          {toast}
        </AppText>
      ) : null}

      {remainingRerolls > 0 ? (
        <Button
          label={`Reroll  ${remainingRerolls}/3`}
          variant="outline"
          size="medium"
          loading={rerolling}
          disabled={loading || !questInfo}
          onPress={onReroll}
          fullWidth={false}
          style={styles.reroll}
        />
      ) : null}

      <Button label="Start quest" variant="primary" disabled={!questInfo} onPress={startQuest} />

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Button
              label="Report quest"
              variant="subtle"
              icon="report"
              onPress={() => {
                setMenuOpen(false);
                setReportOpen(true);
              }}
            />
            <Button
              label="Cancel"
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
        <Pressable style={styles.modalBackdrop} onPress={() => setReportOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">Report quest</AppText>
            <AppText variant="normalBody" tone="body">
              Why are you reporting this quest?
            </AppText>
            <TextField
              label="Reason"
              value={reportReason}
              onChangeText={setReportReason}
              editable={!reportLoading}
              multiline
              style={styles.reportInput}
            />
            <Button
              label="Submit report"
              variant="danger"
              loading={reportLoading}
              disabled={!reportReason.trim()}
              onPress={onReport}
            />
            <Button
              label="Cancel"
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
  const [segment, setSegment] = useState<Segment>('quest');

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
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
    backgroundColor: Palette.base,
  },
  segmentWrap: {
    paddingHorizontal: Spacing.four,
    marginBottom: Spacing.two,
  },
  segments: {
    flexDirection: 'row',
    backgroundColor: Palette.scnd,
    borderRadius: Radius.pill,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  segmentActive: {
    backgroundColor: Palette.prim,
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
  card: {
    backgroundColor: Palette.prim,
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
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.four,
  },
  error: {
    color: '#E57373',
  },
  info: {
    color: '#81C784',
  },
  reroll: {
    alignSelf: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Palette.prim,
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
    backgroundColor: Palette.body,
    marginBottom: Spacing.one,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
