import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, SkeletonList } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { IconButton } from '@/components/ui/touchable';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';
import {
  formatReminderTime,
  NotificationPrefs,
  parseReminderTime,
  type ReminderTime,
} from '@/lib/notifications/prefs';
import { saveReminderTimes } from '@/lib/notifications/quest-reminders';

export default function RemindersScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();

  const [times, setTimes] = useState<ReminderTime[]>([]);
  const [input, setInput] = useState('18:00');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await NotificationPrefs.getReminderTimes();
        if (!cancelled) setTimes(next);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = async (next: ReminderTime[]) => {
    setBusy(true);
    setError(null);
    try {
      setTimes(next);
      const result = await saveReminderTimes(next);
      if (!result.ok) setError(result.message);
      else toast.success(result.message);
    } finally {
      setBusy(false);
    }
  };

  const onAdd = async () => {
    const parsed = parseReminderTime(input);
    if (!parsed) {
      setError(t('reminders.timeFormatError'));
      return;
    }
    const key = formatReminderTime(parsed);
    if (times.some((item) => formatReminderTime(item) === key)) {
      setError(t('reminders.duplicateTimeError'));
      return;
    }
    await persist([...times, parsed]);
  };

  const onRemove = async (time: ReminderTime) => {
    const key = formatReminderTime(time);
    await persist(times.filter((item) => formatReminderTime(item) !== key));
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <ScreenHeader title={t('reminders.title')} subtitle={t('reminders.subtitle')} />

      <View style={styles.addRow}>
        <TextField
          label={t('reminders.timeLabel')}
          value={input}
          onChangeText={setInput}
          autoCapitalize="none"
          keyboardType="numbers-and-punctuation"
          containerStyle={styles.input}
          editable={!busy}
        />
        <Button
          label={t('common.add')}
          size="medium"
          fullWidth={false}
          loading={busy}
          onPress={onAdd}
          style={styles.addBtn}
        />
      </View>

      {error ? (
        <AppText variant="smallBody" tone="danger">
          {error}
        </AppText>
      ) : null}

      {loading ? (
        <SkeletonList rows={2} />
      ) : times.length === 0 ? (
        <EmptyState compact icon="alarm-off" title={t('reminders.empty')} />
      ) : (
        <View style={styles.list}>
          {[...times]
            .sort((a, b) => formatReminderTime(a).localeCompare(formatReminderTime(b)))
            .map((time) => {
              const label = formatReminderTime(time);
              return (
                <ListRow
                  key={label}
                  title={label}
                  icon="alarm"
                  trailing={
                    <IconButton
                      icon="delete-outline"
                      accessibilityLabel={`${t('common.remove')} ${label}`}
                      color={palette.body}
                      disabled={busy}
                      onPress={() => onRemove(time)}
                    />
                  }
                />
              );
            })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
  },
  addBtn: {
    marginBottom: 2,
  },
  list: {
    gap: Spacing.two,
  },
});
