import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

// Email-token verify (POST /auth/verify?token=...) — not a 6-digit code
export default function VerifyScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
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
      setError(t('auth.verifyErrorTokenEmpty'));
      return;
    }

    setLoading(true);
    try {
      const ok = await AuthService.verify(token.trim());
      if (!ok) {
        setError(t('auth.verifyErrorInvalid'));
        return;
      }
      setInfo(t('auth.verifySuccess'));
      router.replace({ pathname: '/(auth)/login', params: { verified: '1' } });
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim() || !email.includes('@')) {
      setError(t('auth.verifyErrorEmailInvalid'));
      return;
    }
    setResending(true);
    try {
      const ok = await AuthService.resendVerification(email.trim());
      if (!ok) {
        setError(t('auth.verifyErrorResend'));
        return;
      }
      setInfo(t('auth.verifyResendSuccess'));
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">{t('auth.verifyTitle')}</AppText>
        <AppText variant="normalBody" tone="body">
          {t('auth.verifySubtitle')}
        </AppText>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
        <TextField
          label={t('auth.verifyTokenLabel')}
          autoCapitalize="none"
          autoCorrect={false}
          value={token}
          onChangeText={setToken}
          editable={!loading}
          onSubmitEditing={onVerify}
        />

        <TextField
          label={t('auth.verifyEmailLabel')}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          editable={!loading && !resending}
        />

        {error ? (
          <AppText variant="smallBody" tone="danger">
            {error}
          </AppText>
        ) : null}
        {info ? (
          <AppText variant="smallBody" tone="body">
            {info}
          </AppText>
        ) : null}

        <Button label={t('auth.verifyButton')} loading={loading} disabled={!canSubmit} onPress={onVerify} />
        <Button
          label={t('auth.resendEmailButton')}
          variant="outline"
          size="medium"
          loading={resending}
          onPress={onResend}
        />
        <Button
          label={t('auth.backToLogin')}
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
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
});
