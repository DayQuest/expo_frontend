import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { NotificationPrefs } from '@/lib/notifications/prefs';
import { syncQuestReminders } from '@/lib/notifications/quest-reminders';

type Sheet = 'password' | 'delete' | null;

export default function SettingsScreen() {
  const { signOut } = useAuth();
  const [sheet, setSheet] = useState<Sheet>(null);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const [oldError, setOldError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [pushEnabled, setPushEnabled] = useState(true);
  const [morningEnabled, setMorningEnabled] = useState(true);
  const [followerEnabled, setFollowerEnabled] = useState(true);
  const [likesEnabled, setLikesEnabled] = useState(true);
  const [marketingEnabled, setMarketingEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [push, morning, follower, likes, marketing] = await Promise.all([
        NotificationPrefs.getPushEnabled(),
        NotificationPrefs.getMorningQuestEnabled(),
        NotificationPrefs.getNewFollowerEnabled(),
        NotificationPrefs.getLikesCommentsEnabled(),
        NotificationPrefs.getMarketingEnabled(),
      ]);
      if (cancelled) return;
      setPushEnabled(push);
      setMorningEnabled(morning);
      setFollowerEnabled(follower);
      setLikesEnabled(likes);
      setMarketingEnabled(marketing);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applyReminderSync = async () => {
    const result = await syncQuestReminders();
    if (!result.ok) setToast(result.message);
  };

  const resetSheetFields = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setDeletePassword('');
    setOldError(null);
    setNewError(null);
    setConfirmError(null);
    setDeleteError(null);
  };

  const closeSheet = () => {
    if (loading) return;
    setSheet(null);
    resetSheetFields();
  };

  const onChangePassword = async () => {
    let invalid = false;
    if (!oldPassword) {
      setOldError('Current password is required');
      invalid = true;
    } else setOldError(null);

    if (!newPassword || newPassword.length < 6) {
      setNewError('New password must be at least 6 characters');
      invalid = true;
    } else setNewError(null);

    if (confirmPassword !== newPassword) {
      setConfirmError('Passwords do not match');
      invalid = true;
    } else setConfirmError(null);

    if (invalid) return;

    setLoading(true);
    try {
      const ok = await AuthService.changePassword(oldPassword, newPassword);
      if (!ok) {
        setOldError('Current password is wrong, or the request failed.');
        return;
      }
      setSheet(null);
      resetSheetFields();
      setToast('Password updated.');
    } finally {
      setLoading(false);
    }
  };

  const onDeleteAccount = async () => {
    if (!deletePassword) {
      setDeleteError('Enter your password to confirm.');
      return;
    }
    setDeleteError(null);
    setLoading(true);
    try {
      const ok = await AuthService.deleteAccount(deletePassword);
      if (!ok) {
        setDeleteError('Could not delete account. Check your password.');
        return;
      }
      await signOut();
      router.replace('/(auth)/welcome');
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete account?',
      'This cannot be undone. All your data will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onDeleteAccount },
      ],
    );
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

      <AppText variant="bigHeader">Settings</AppText>
      {toast ? (
        <AppText variant="smallBody" style={styles.toast}>
          {toast}
        </AppText>
      ) : null}

      <View style={styles.section}>
        <AppText variant="mediumHeader">Account</AppText>
        <Button
          label="Change password"
          variant="outline"
          size="medium"
          onPress={() => setSheet('password')}
        />
        <Button
          label="Delete account"
          variant="danger"
          size="medium"
          onPress={() => setSheet('delete')}
        />
      </View>

      <View style={styles.section}>
        <AppText variant="mediumHeader">Notifications</AppText>
        <PrefRow
          label="Push notifications"
          value={pushEnabled}
          onChange={async (value) => {
            setPushEnabled(value);
            await NotificationPrefs.setPushEnabled(value);
            await applyReminderSync();
          }}
        />
        <PrefRow
          label="Morning quest (08:00)"
          value={morningEnabled}
          onChange={async (value) => {
            setMorningEnabled(value);
            await NotificationPrefs.setMorningQuestEnabled(value);
            await applyReminderSync();
          }}
        />
        <PrefRow
          label="New followers"
          value={followerEnabled}
          onChange={async (value) => {
            setFollowerEnabled(value);
            await NotificationPrefs.setNewFollowerEnabled(value);
          }}
        />
        <PrefRow
          label="Likes & comments"
          value={likesEnabled}
          onChange={async (value) => {
            setLikesEnabled(value);
            await NotificationPrefs.setLikesCommentsEnabled(value);
          }}
        />
        <PrefRow
          label="Marketing"
          value={marketingEnabled}
          onChange={async (value) => {
            setMarketingEnabled(value);
            await NotificationPrefs.setMarketingEnabled(value);
          }}
        />
        <Button
          label="Quest reminder times"
          variant="outline"
          size="medium"
          onPress={() => router.push('/reminders' as unknown as Href)}
        />
      </View>

      <View style={styles.section}>
        <AppText variant="mediumHeader">Legal</AppText>
        <Button
          label="Terms of Service"
          variant="subtle"
          size="medium"
          onPress={() => router.push('/legal/agb' as unknown as Href)}
        />
        <Button
          label="Privacy Policy"
          variant="subtle"
          size="medium"
          onPress={() => router.push('/legal/datenschutz' as unknown as Href)}
        />
      </View>

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={closeSheet}>
        <Pressable style={styles.backdrop} onPress={closeSheet}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            {sheet === 'password' ? (
              <>
                <AppText variant="mediumHeader">Change password</AppText>
                <TextField
                  label="Current password"
                  secureTextEntry
                  value={oldPassword}
                  onChangeText={setOldPassword}
                  error={oldError}
                  editable={!loading}
                />
                <TextField
                  label="New password"
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                  error={newError}
                  editable={!loading}
                  valid={newPassword.length >= 6}
                />
                <TextField
                  label="Confirm new password"
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  error={confirmError}
                  editable={!loading}
                />
                <Button label="Save" loading={loading} onPress={onChangePassword} />
                <Button
                  label="Cancel"
                  variant="subtle"
                  size="medium"
                  disabled={loading}
                  onPress={closeSheet}
                />
              </>
            ) : null}

            {sheet === 'delete' ? (
              <>
                <AppText variant="mediumHeader">Delete account</AppText>
                <AppText variant="normalBody" tone="body">
                  Enter your password to permanently delete your DayQuest account.
                </AppText>
                <TextField
                  label="Password"
                  secureTextEntry
                  value={deletePassword}
                  onChangeText={setDeletePassword}
                  error={deleteError}
                  editable={!loading}
                />
                <Button
                  label="Delete forever"
                  variant="danger"
                  loading={loading}
                  onPress={confirmDelete}
                />
                <Button
                  label="Cancel"
                  variant="subtle"
                  size="medium"
                  disabled={loading}
                  onPress={closeSheet}
                />
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function PrefRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void | Promise<void>;
}) {
  return (
    <View style={styles.prefRow}>
      <AppText variant="normalBody" style={styles.prefLabel}>
        {label}
      </AppText>
      <Switch
        value={value}
        onValueChange={(next) => {
          void onChange(next);
        }}
        trackColor={{ false: Palette.scnd, true: Palette.success }}
        thumbColor={Palette.header}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  section: {
    gap: Spacing.two,
    backgroundColor: Palette.prim,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  prefLabel: {
    flex: 1,
  },
  toast: {
    color: '#81C784',
  },
  backdrop: {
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
});
