import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n, type TranslationKey } from '@/lib/i18n';

const PITCH: {
  icon: keyof typeof MaterialIcons.glyphMap;
  title: TranslationKey;
  body: TranslationKey;
}[] = [
  { icon: 'flag', title: 'auth.pitchQuestTitle', body: 'auth.pitchQuestBody' },
  { icon: 'videocam', title: 'auth.pitchVideoTitle', body: 'auth.pitchVideoBody' },
  {
    icon: 'local-fire-department',
    title: 'auth.pitchStreakTitle',
    body: 'auth.pitchStreakBody',
  },
];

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
        {/* First-time visitors need the pitch before the buttons: what DayQuest is, in three beats. */}
        {PITCH.map((item) => (
          <View key={item.title} style={styles.pitchRow}>
            <View style={[styles.pitchIcon, { backgroundColor: palette.scnd }]}>
              <MaterialIcons name={item.icon} size={IconSize.md} color={palette.accent} />
            </View>
            <View style={styles.pitchText}>
              <AppText variant="bigBody">{t(item.title)}</AppText>
              <AppText variant="normalBody" tone="body">
                {t(item.body)}
              </AppText>
            </View>
          </View>
        ))}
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
    paddingBottom: Spacing.four,
    gap: Spacing.three,
  },
  pitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  pitchIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pitchText: {
    flex: 1,
  },
  sheet: {
    borderRadius: Radius.sheet,
    borderCurve: 'continuous',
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
