import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService, type TwoFactorMethod } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

type TwoFactorParams = {
  challengeToken?: string | string[];
  method?: string | string[];
  username?: string | string[];
};

export default function TwoFactorLoginScreen() {
  const { refreshSession } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
  const params = useLocalSearchParams<TwoFactorParams>();

  const challengeToken = firstParam(params.challengeToken).trim();
  const rawMethod = firstParam(params.method).toUpperCase();
  const method: TwoFactorMethod = rawMethod === 'EMAIL' ? 'EMAIL' : 'TOTP';
  const username = firstParam(params.username).trim() || t('common.unknown');

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const onVerify = async () => {
    setError(null);
    setInfo(null);
    if (!challengeToken) {
      setError(t('twoFactor.errorChallengeMissing'));
      return;
    }
    if (!code.trim()) {
      setError(t('twoFactor.errorCodeEmpty'));
      return;
    }

    setLoading(true);
    try {
      const result = await AuthService.verifyTwoFactorLogin(challengeToken, code.trim());
      if (result.status === 'network_error') {
        setError(t('twoFactor.errorNetwork'));
        return;
      }
      if (result.status !== 'success') {
        setError(t('twoFactor.errorInvalidCode'));
        return;
      }
      await refreshSession();
      router.replace('/(tabs)');
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    if (!challengeToken || resending) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const res = await AuthService.resendTwoFactorLoginCode(challengeToken);
      if (res.ok) {
        setInfo(t('twoFactor.resendSuccess'));
      } else {
        setError(t('twoFactor.resendError'));
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">{t('twoFactor.title')}</AppText>
        <AppText variant="normalBody" tone="body">
          {method === 'EMAIL'
            ? t('twoFactor.subtitleEmail', { username })
            : t('twoFactor.subtitleTotp', { username })}
        </AppText>
        <AppText variant="smallBody" tone="body">
          {t('twoFactor.recoveryHint')}
        </AppText>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
        <TextField
          label={t('twoFactor.codeLabel')}
          placeholder={t('twoFactor.codePlaceholder')}
          autoCapitalize="characters"
          autoCorrect={false}
          keyboardType="default"
          value={code}
          onChangeText={setCode}
          editable={!loading}
          onSubmitEditing={onVerify}
        />

        {error ? (
          <AppText variant="smallBody" tone="danger">
            {error}
          </AppText>
        ) : null}
        {info ? (
          <AppText variant="smallBody" tone="success">
            {info}
          </AppText>
        ) : null}

        <Button label={t('twoFactor.verifyButton')} loading={loading} onPress={onVerify} />

        {method === 'EMAIL' ? (
          <Button
            label={t('twoFactor.resendButton')}
            variant="outline"
            size="medium"
            loading={resending}
            disabled={loading || !challengeToken}
            onPress={onResend}
          />
        ) : null}

        <Button
          label={t('twoFactor.backToLogin')}
          variant="subtle"
          size="medium"
          disabled={loading}
          onPress={() => router.replace('/(auth)/login')}
        />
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
  sheet: {
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
});
