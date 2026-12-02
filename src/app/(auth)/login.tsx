import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';

export default function LoginScreen() {
  const { refreshSession } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // Arriving from a successful email verification: say so, the verify screen is already gone.
  const { verified, expired } = useLocalSearchParams<{ verified?: string; expired?: string }>();
  const [formInfo, setFormInfo] = useState<string | null>(
    verified === '1' ? t('auth.verifySuccess') : expired === '1' ? t('auth.sessionExpired') : null,
  );
  const [loading, setLoading] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const onLogin = async () => {
    let hasError = false;
    setUsernameError(null);
    setPasswordError(null);
    setFormError(null);
    setFormInfo(null);

    if (!username.trim()) {
      setUsernameError(t('auth.loginErrorUsernameEmpty'));
      hasError = true;
    }
    if (!password) {
      setPasswordError(t('auth.loginErrorPasswordEmpty'));
      hasError = true;
    }
    if (hasError) return;

    setLoading(true);
    try {
      const result = await AuthService.login(username.trim(), password);
      if (result.status === 'network_error') {
        setFormError(t('auth.loginErrorNetwork'));
        return;
      }
      if (result.status === 'two_factor_required') {
        router.push({
          pathname: '/(auth)/two-factor' as unknown as '/(auth)/login',
          params: {
            challengeToken: result.challengeToken,
            method: result.method,
            username: result.username,
          },
        } as unknown as Href);
        return;
      }
      if (result.status !== 'success') {
        setFormError(t('auth.loginErrorFailed'));
        return;
      }
      await refreshSession();
      router.replace('/(tabs)');
    } finally {
      setLoading(false);
    }
  };

  const onForgotPassword = async () => {
    setFormError(null);
    setFormInfo(null);
    if (!resetEmail.trim()) {
      setFormError(t('auth.resetEmailRequired'));
      return;
    }
    setResetLoading(true);
    try {
      const email = resetEmail.trim();
      const ok = await AuthService.forgotPassword(email);
      if (ok) {
        setShowForgot(false);
        router.push({
          pathname: '/(auth)/reset-password',
          params: { email },
        });
      } else {
        setFormError(t('auth.resetEmailFailed'));
      }
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <BrandLogo height={32} style={styles.logo} />
        <AppText variant="bigHeader">{t('auth.loginTitle')}</AppText>
        <AppText variant="normalBody" tone="body" style={styles.subtitle}>
          {t('auth.loginSubtitle')}
        </AppText>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
        <TextField
          label={t('auth.username')}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          value={username}
          onChangeText={setUsername}
          error={usernameError}
          editable={!loading}
        />
        <TextField
          label={t('auth.password')}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          error={passwordError}
          editable={!loading}
          onSubmitEditing={onLogin}
        />

        <Touchable
          onPress={() => {
            setShowForgot((v) => !v);
            setFormError(null);
          }}
          style={styles.forgot}>
          <AppText variant="smallBody" tone="body">
            {t('auth.forgotPassword')}
          </AppText>
        </Touchable>

        {showForgot ? (
          <View style={styles.resetBlock}>
            <TextField
              label={t('auth.email')}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              value={resetEmail}
              onChangeText={setResetEmail}
              editable={!resetLoading}
            />
            <Button
              label={t('auth.sendResetLink')}
              size="medium"
              variant="outline"
              loading={resetLoading}
              onPress={onForgotPassword}
            />
            <Touchable
              onPress={() =>
                router.push({
                  pathname: '/(auth)/reset-password',
                  params: resetEmail.trim() ? { email: resetEmail.trim() } : {},
                })
              }>
              <AppText variant="smallBody" tone="body">
                {t('auth.alreadyHaveResetToken')}
              </AppText>
            </Touchable>
          </View>
        ) : null}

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

        <Button label={t('auth.logIn')} loading={loading} onPress={onLogin} />

        <View style={styles.footer}>
          <AppText variant="smallBody" tone="body">
            {t('auth.noAccount')}
          </AppText>
          <Link href="/(auth)/register" asChild>
            <Touchable>
              <AppText variant="smallBody">{t('auth.register')}</AppText>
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
  logo: {
    marginBottom: Spacing.four,
  },
  subtitle: {
    maxWidth: 280,
  },
  sheet: {
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  forgot: {
    alignSelf: 'flex-end',
  },
  resetBlock: {
    gap: Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
});
