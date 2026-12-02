import { MaterialIcons } from '@expo/vector-icons';
import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { BETA_GATE_ENABLED } from '@/constants/api';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';

export default function RegisterScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [betaKey, setBetaKey] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onRegister = async () => {
    setError(null);
    if (!username.trim() || !email.trim() || !password) {
      setError(t('auth.registerErrorEmpty'));
      return;
    }
    if (!email.includes('@')) {
      setError(t('auth.registerErrorEmailInvalid'));
      return;
    }
    if (password.length < 8) {
      setError(t('auth.registerErrorPasswordShort'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.registerErrorPasswordMatch'));
      return;
    }
    if (BETA_GATE_ENABLED && !betaKey.trim()) {
      setError(t('auth.registerErrorBetaEmpty'));
      return;
    }
    if (!acceptedTerms) {
      setError(t('auth.registerErrorTerms'));
      return;
    }

    setLoading(true);
    try {
      if (BETA_GATE_ENABLED) {
        const keyValid = await AuthService.validateBetaKey(betaKey.trim());
        if (keyValid === null) {
          setError(t('auth.registerErrorNetwork'));
          return;
        }
        if (!keyValid) {
          setError(t('auth.registerErrorBetaInvalid'));
          return;
        }
      }

      const registered = await AuthService.register(
        username.trim(),
        email.trim(),
        password,
        BETA_GATE_ENABLED ? betaKey.trim() : undefined,
        acceptedTerms,
      );

      if (!registered.ok) {
        if (registered.reason === 'network') {
          setError(t('auth.registerErrorNetwork'));
        } else if (registered.reason === 'invalid_beta_key') {
          setError(t('auth.registerErrorBetaInvalid'));
        } else if (registered.reason === 'terms') {
          setError(t('auth.registerErrorTerms'));
        } else if (registered.reason === 'taken') {
          setError(t('auth.registerErrorTaken'));
        } else {
          setError(t('auth.registerErrorGeneric'));
        }
        return;
      }

      // Verify required before login works
      router.replace({
        pathname: '/(auth)/verify',
        params: { email: email.trim() },
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">{t('auth.registerTitle')}</AppText>
        <AppText variant="normalBody" tone="body">
          {t('auth.registerSubtitle')}
        </AppText>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
        <TextField
          label={t('auth.username')}
          autoCapitalize="none"
          autoCorrect={false}
          value={username}
          onChangeText={setUsername}
          editable={!loading}
        />
        <TextField
          label={t('auth.email')}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
          editable={!loading}
          valid={email.includes('@')}
        />
        <TextField
          label={t('auth.password')}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          editable={!loading}
          valid={password.length >= 8}
        />
        <TextField
          label={t('auth.confirmPassword')}
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          editable={!loading}
          valid={confirmPassword.length >= 8 && confirmPassword === password}
        />
        {BETA_GATE_ENABLED ? (
          <TextField
            label={t('auth.betaKey')}
            placeholder={t('auth.betaKeyPlaceholder')}
            autoCapitalize="characters"
            autoCorrect={false}
            value={betaKey}
            onChangeText={setBetaKey}
            editable={!loading}
          />
        ) : null}

        {error ? (
          <AppText variant="smallBody" tone="danger">
            {error}
          </AppText>
        ) : null}

        <Touchable
          style={styles.termsRow}
          onPress={() => !loading && setAcceptedTerms((value) => !value)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptedTerms }}>
          <View
            style={[
              styles.checkbox,
              { borderColor: palette.border, backgroundColor: palette.base },
              acceptedTerms && { backgroundColor: palette.header, borderColor: palette.header },
            ]}>
            {acceptedTerms ? (
              <MaterialIcons name="check" size={16} color={palette.base} />
            ) : null}
          </View>
          <AppText variant="smallBody" tone="body" style={styles.termsText}>
            {t('auth.termsAccept')}
          </AppText>
        </Touchable>

        <Button label={t('auth.register')} loading={loading} onPress={onRegister} />

        <View style={styles.legalLinks}>
          <AppText variant="smallBody" tone="body">
            {t('auth.termsNoticePrefix')}
          </AppText>
          <View style={styles.legalRow}>
            <Touchable onPress={() => router.push('/legal/agb' as unknown as Href)}>
              <AppText variant="smallBody" style={styles.legalLink}>
                {t('auth.termsOfService')}
              </AppText>
            </Touchable>
            <AppText variant="smallBody" tone="body">
              {t('auth.termsAnd')}
            </AppText>
            <Touchable onPress={() => router.push('/legal/datenschutz' as unknown as Href)}>
              <AppText variant="smallBody" style={styles.legalLink}>
                {t('auth.privacyPolicy')}
              </AppText>
            </Touchable>
          </View>
        </View>

        <View style={styles.footer}>
          <AppText variant="smallBody" tone="body">
            {t('auth.alreadyHaveAccount')}
          </AppText>
          <Link href="/(auth)/login" asChild>
            <Touchable>
              <AppText variant="smallBody">{t('auth.logIn')}</AppText>
            </Touchable>
          </Link>
        </View>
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
  legalLinks: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: Radius.small,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  termsText: {
    flex: 1,
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  legalLink: {
    textDecorationLine: 'underline',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
