import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { AuthService } from '@/lib/auth/auth-service';
import { firstParam } from '@/lib/route-params';

// Email-token verify (POST /auth/verify?token=...) — not a 6-digit code
export default function VerifyScreen() {
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const emailFromRoute = firstParam(params.email) ?? '';
  const tokenFromLink = firstParam(params.token)?.trim() ?? '';

  const [token, setToken] = useState(tokenFromLink);
  const [seenLinkToken, setSeenLinkToken] = useState(tokenFromLink);
  if (tokenFromLink !== seenLinkToken) {
    setSeenLinkToken(tokenFromLink);
    if (tokenFromLink) setToken(tokenFromLink);
  }

  const [email, setEmail] = useState(emailFromRoute);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const canSubmit = token.trim().length > 0;

  const onVerify = async () => {
    setError(null);
    setInfo(null);
    if (!canSubmit) {
      setError('Paste the verification token from your email');
      return;
    }

    setLoading(true);
    try {
      const ok = await AuthService.verify(token.trim());
      if (!ok) {
        setError('Invalid or expired verification token');
        return;
      }
      setInfo('Email verified. You can log in now.');
      router.replace('/(auth)/login');
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Enter the email used at registration to resend');
      return;
    }
    setResending(true);
    try {
      const ok = await AuthService.resendVerification(email.trim());
      if (!ok) {
        setError('Could not resend verification email');
        return;
      }
      setInfo('If that account exists and is unverified, a new email was sent.');
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">Verify email</AppText>
        <AppText variant="normalBody" tone="body">
          Open the link in your email, or paste the verification token here.
        </AppText>
      </View>

      <View style={styles.sheet}>
        <TextField
          label="Verification token"
          autoCapitalize="none"
          autoCorrect={false}
          value={token}
          onChangeText={setToken}
          editable={!loading}
          onSubmitEditing={onVerify}
        />

        <TextField
          label="Email (for resend)"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          editable={!loading && !resending}
        />

        {error ? (
          <AppText variant="smallBody" style={styles.error}>
            {error}
          </AppText>
        ) : null}
        {info ? (
          <AppText variant="smallBody" style={styles.info}>
            {info}
          </AppText>
        ) : null}

        <Button label="Verify" loading={loading} disabled={!canSubmit} onPress={onVerify} />
        <Button
          label="Resend email"
          variant="outline"
          size="medium"
          loading={resending}
          onPress={onResend}
        />
        <Button
          label="Back to login"
          variant="outline"
          size="medium"
          onPress={() => router.replace('/(auth)/login')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.five,
  },
  hero: {
    gap: Spacing.two,
    marginTop: Spacing.four,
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
    color: Palette.body,
  },
});
