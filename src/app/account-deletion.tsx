import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

/**
 * Public account-deletion page required by Google Play Data Safety and the
 * App Store account-deletion guideline. Reachable without signing in.
 */
export default function AccountDeletionScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const { isLoggedIn } = useAuth();

  return (
    <Screen scroll contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace((isLoggedIn ? '/(tabs)' : '/(auth)/welcome') as Href);
          }
        }}
      />

      <AppText variant="bigHeader">{t('accountDeletion.title')}</AppText>
      <AppText variant="normalBody" tone="body">
        {t('accountDeletion.body')}
      </AppText>

      <View style={[styles.card, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('accountDeletion.stepsTitle')}</AppText>
        <AppText variant="normalBody" tone="body">
          1. {t('accountDeletion.step1')}
        </AppText>
        <AppText variant="normalBody" tone="body">
          2. {t('accountDeletion.step2')}
        </AppText>
        <AppText variant="normalBody" tone="body">
          3. {t('accountDeletion.step3')}
        </AppText>
        <AppText variant="smallBody" tone="body">
          {t('accountDeletion.note')}
        </AppText>
      </View>

      <View style={[styles.card, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('accountDeletion.contactTitle')}</AppText>
        <AppText variant="normalBody" tone="body">
          {t('accountDeletion.contact')}
        </AppText>
      </View>

      <Button
        label={isLoggedIn ? t('accountDeletion.settingsButton') : t('accountDeletion.loginButton')}
        variant="primary"
        onPress={() =>
          isLoggedIn ? router.push('/settings') : router.push('/(auth)/login')
        }
      />
      <Button
        label={t('accountDeletion.privacyButton')}
        variant="subtle"
        size="medium"
        onPress={() => router.push('/legal/datenschutz')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  card: {
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.two,
  },
});
