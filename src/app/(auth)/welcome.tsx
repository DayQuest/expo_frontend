import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

/**
 * Auth entry matching the style-cheat mockup:
 * "Welcome!" + sheet with Register (primary) / Log in (outline) / Guest (subtle).
 */
export default function WelcomeScreen() {
  const { enterGuestMode } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
  const [guestBusy, setGuestBusy] = useState(false);

  const onContinueAsGuest = async () => {
    if (guestBusy) return;
    setGuestBusy(true);
    try {
      await enterGuestMode();
      router.replace('/(tabs)');
    } finally {
      setGuestBusy(false);
    }
  };

  return (
    <Screen contentStyle={styles.screen}>
      <View style={styles.brand}>
        <BrandLogo height={56} style={styles.brandLogo} />
      </View>
      <View style={styles.hero}>
        <AppText variant="bigHeader">{t('auth.welcomeTitle')}</AppText>
      </View>

      <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
        <AppText variant="normalBody" tone="body" style={styles.subtitle}>
          {t('auth.welcomeSubtitle')}
        </AppText>

        <Button
          label={t('auth.register')}
          variant="primary"
          onPress={() => router.push('/(auth)/register')}
        />

        <AppText variant="smallBody" tone="body" style={styles.or}>
          {t('common.or')}
        </AppText>

        <Button
          label={t('auth.logIn')}
          variant="outline"
          onPress={() => router.push('/(auth)/login')}
        />

        <Button
          label={t('auth.continueAsGuest')}
          variant="subtle"
          size="medium"
          loading={guestBusy}
          onPress={onContinueAsGuest}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'space-between',
    paddingBottom: Spacing.five,
  },
  brand: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogo: {
    alignSelf: 'center',
  },
  hero: {
    paddingBottom: Spacing.five,
  },
  sheet: {
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  subtitle: {
    marginBottom: Spacing.two,
  },
  or: {
    textAlign: 'center',
  },
});
