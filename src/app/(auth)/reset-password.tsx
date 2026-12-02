import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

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
  const { palette } = useTheme();
  const { t } = useI18n();
  const params = useLocalSearchParams<ResetParams>();
  const linkToken = firstParam(params.token).trim();
  const emailParam = firstParam(params.email).trim();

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
      setTokenError(t('auth.resetErrorTokenEmpty'));
      invalid = true;
    } else setTokenError(null);

    if (!password) {
      setPasswordError(t('auth.resetErrorPasswordEmpty'));
      invalid = true;
    } else if (password.length < 6) {
      setPasswordError(t('auth.resetErrorPasswordShort'));
      invalid = true;
    } else setPasswordError(null);

    if (confirm !== password) {
      setConfirmError(t('auth.resetErrorPasswordMatch'));
      invalid = true;
    } else setConfirmError(null);

    if (invalid) return;

    setLoading(true);
    try {
      const ok = await AuthService.resetPassword(token.trim(), password);
      if (!ok) {
        setFormError(t('auth.resetErrorInvalidToken'));
        return;
      }
      setFormInfo(t('auth.resetSuccess'));
      setTimeout(() => router.replace('/(auth)/login'), 900);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">{t('auth.resetTitle')}</AppText>
        <AppText variant="normalBody" tone="body" style={styles.subtitle}>
          {emailParam
            ? t('auth.resetSubtitleEmail', { email: emailParam })
            : t('auth.resetSubtitleDefault')}
        </AppText>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
        <TextField
          label={t('auth.resetTokenLabel')}
          autoCapitalize="none"
          autoCorrect={false}
          value={token}
          onChangeText={setToken}
          error={tokenError}
          editable={!loading}
        />
        <TextField
          label={t('auth.newPasswordLabel')}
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
          label={t('auth.confirmPasswordLabel')}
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
          <AppText variant="smallBody" tone="danger">
            {formError}
          </AppText>
        ) : null}
        {formInfo ? (
          <AppText variant="smallBody" tone="success">
            {formInfo}
          </AppText>
        ) : null}

        <Button label={t('auth.setNewPasswordButton')} loading={loading} onPress={onSubmit} />

        <View style={styles.footer}>
          <Link href="/(auth)/login" asChild>
            <Touchable>
              <AppText variant="smallBody">{t('twoFactor.backToLogin')}</AppText>
            </Touchable>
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
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  footer: {
    alignItems: 'center',
    marginTop: Spacing.one,
  },
});
