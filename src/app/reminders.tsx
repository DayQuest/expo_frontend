import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import {
  formatReminderTime,
  NotificationPrefs,
  parseReminderTime,
  type ReminderTime,
} from '@/lib/notifications/prefs';
import { saveReminderTimes } from '@/lib/notifications/quest-reminders';

export default function RemindersScreen() {
  const [times, setTimes] = useState<ReminderTime[]>([]);
  const [input, setInput] = useState('18:00');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
    setToast(null);
    try {
      setTimes(next);
      const result = await saveReminderTimes(next);
      if (!result.ok) setError(result.message);
      else setToast(result.message);
    } finally {
      setBusy(false);
    }
  };

  const onAdd = async () => {
    const parsed = parseReminderTime(input);
    if (!parsed) {
      setError('Use HH:MM (e.g. 08:30).');
      return;
    }
    const key = formatReminderTime(parsed);
    if (times.some((t) => formatReminderTime(t) === key)) {
      setError('That time is already set.');
      return;
    }
    await persist([...times, parsed]);
  };

  const onRemove = async (time: ReminderTime) => {
    const key = formatReminderTime(time);
    await persist(times.filter((t) => formatReminderTime(t) !== key));
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <Button
        label="Back"
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="bigHeader">Quest reminders</AppText>
      <AppText variant="normalBody" tone="body">
        Local daily reminders. Morning 8:00 is controlled in Settings.
      </AppText>

      <View style={styles.addRow}>
        <TextField
          label="Time (HH:MM)"
          value={input}
          onChangeText={setInput}
          autoCapitalize="none"
          keyboardType="numbers-and-punctuation"
          containerStyle={styles.input}
          editable={!busy}
        />
        <Button
          label="Add"
          size="medium"
          fullWidth={false}
          loading={busy}
          onPress={onAdd}
          style={styles.addBtn}
        />
      </View>

      {error ? (
        <AppText variant="smallBody" style={styles.error}>
          {error}
        </AppText>
      ) : null}
      {toast ? (
        <AppText variant="smallBody" style={styles.toast}>
          {toast}
        </AppText>
      ) : null}

      {loading ? (
        <AppText variant="normalBody" tone="body">
          Loading…
        </AppText>
      ) : times.length === 0 ? (
        <AppText variant="normalBody" tone="body">
          No custom reminders yet.
        </AppText>
      ) : (
        <View style={styles.list}>
          {times.map((time) => {
            const label = formatReminderTime(time);
            return (
              <View key={label} style={styles.row}>
                <AppText variant="mediumHeader">{label}</AppText>
                <Button
                  label="Remove"
                  variant="subtle"
                  size="small"
                  fullWidth={false}
                  disabled={busy}
                  onPress={() => onRemove(time)}
                />
              </View>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.prim,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  error: {
    color: '#E57373',
  },
  toast: {
    color: '#81C784',
  },
});
