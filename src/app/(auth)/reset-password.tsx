import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { AuthService } from '@/lib/auth/auth-service';

type ResetParams = {
  token?: string;
  email?: string;
};

/**
 * Completes password reset with token from email deep link:
 * dayquest://reset-password?token=...
 * Manual token entry is supported when the link only delivers an email code.
 */
export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<ResetParams>();
  const linkToken = (Array.isArray(params.token) ? params.token[0] : params.token)?.trim() ?? '';

  const [token, setToken] = useState(linkToken);
  const [seenLinkToken, setSeenLinkToken] = useState(linkToken);
  if (linkToken !== seenLinkToken) {
    setSeenLinkToken(linkToken);
    if (linkToken) setToken(linkToken);
  }

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formInfo, setFormInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    setFormError(null);
    setFormInfo(null);
    let invalid = false;

    if (!token.trim()) {
      setTokenError('Reset token is required');
      invalid = true;
    } else setTokenError(null);

    if (!password) {
      setPasswordError('New password is required');
      invalid = true;
    } else if (password.length < 6) {
      setPasswordError('Password must be at least 6 characters');
      invalid = true;
    } else setPasswordError(null);

    if (confirm !== password) {
      setConfirmError('Passwords do not match');
      invalid = true;
    } else setConfirmError(null);

    if (invalid) return;

    setLoading(true);
    try {
      const ok = await AuthService.resetPassword(token.trim(), password);
      if (!ok) {
        setFormError('Invalid or expired token. Request a new reset email.');
        return;
      }
      setFormInfo('Password updated. You can log in now.');
      setTimeout(() => router.replace('/(auth)/login'), 900);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">Reset password</AppText>
        <AppText variant="normalBody" tone="body" style={styles.subtitle}>
          {params.email
            ? `Enter the token from the email sent to ${params.email}.`
            : 'Paste the token from your reset email, then choose a new password.'}
        </AppText>
      </View>

      <View style={styles.sheet}>
        <TextField
          label="Reset token"
          autoCapitalize="none"
          autoCorrect={false}
          value={token}
          onChangeText={setToken}
          error={tokenError}
          editable={!loading}
        />
        <TextField
          label="New password"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          value={password}
          onChangeText={setPassword}
          error={passwordError}
          editable={!loading}
          valid={password.length >= 6}
        />
        <TextField
          label="Confirm password"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          value={confirm}
          onChangeText={setConfirm}
          error={confirmError}
          editable={!loading}
          onSubmitEditing={onSubmit}
        />

        {formError ? (
          <AppText variant="smallBody" style={styles.error}>
            {formError}
          </AppText>
        ) : null}
        {formInfo ? (
          <AppText variant="smallBody" style={styles.info}>
            {formInfo}
          </AppText>
        ) : null}

        <Button label="Set new password" loading={loading} onPress={onSubmit} />

        <View style={styles.footer}>
          <Link href="/(auth)/login" asChild>
            <Pressable>
              <AppText variant="smallBody">Back to log in</AppText>
            </Pressable>
          </Link>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'flex-end',
    gap: Spacing.four,
    paddingBottom: Spacing.five,
  },
  hero: {
    gap: Spacing.two,
    marginTop: Spacing.six,
  },
  subtitle: {
    maxWidth: 320,
  },
  sheet: {
    backgroundColor: Palette.prim,
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  error: {
    color: '#E57373',
  },
  info: {
    color: '#81C784',
  },
  footer: {
    alignItems: 'center',
    marginTop: Spacing.one,
  },
});
