import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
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
      <ScreenHeader
        title={t('accountDeletion.title')}
        subtitle={t('accountDeletion.body')}
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace((isLoggedIn ? '/(tabs)' : '/(auth)/welcome') as Href);
          }
        }}
      />

      <Card>
        <AppText variant="mediumHeader">{t('accountDeletion.stepsTitle')}</AppText>
        {[t('accountDeletion.step1'), t('accountDeletion.step2'), t('accountDeletion.step3')].map(
          (step, i) => (
            <View key={i} style={styles.step}>
              <View style={[styles.stepNum, { backgroundColor: palette.scnd }]}>
                <AppText variant="smallBody">{i + 1}</AppText>
              </View>
              <AppText variant="normalBody" tone="body" style={styles.stepText}>
                {step}
              </AppText>
            </View>
          ),
        )}
        <AppText variant="smallBody" tone="body">
          {t('accountDeletion.note')}
        </AppText>
      </Card>

      <Card>
        <AppText variant="mediumHeader">{t('accountDeletion.contactTitle')}</AppText>
        <AppText variant="normalBody" tone="body" selectable>
          {t('accountDeletion.contact')}
        </AppText>
      </Card>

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
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    flex: 1,
  },
});
