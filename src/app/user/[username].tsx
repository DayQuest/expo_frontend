import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileView } from '@/components/profile/profile-view';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';
import { buildProfileMeta, useWebMeta } from '@/lib/web-seo';

export default function UserProfileScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const { isLoggedIn, isGuest } = useAuth();
  const { username } = useLocalSearchParams<{ username: string | string[] }>();
  const resolved = firstParam(username).trim();

  useWebMeta(resolved ? buildProfileMeta({ username: resolved }) : null);

  if (!resolved) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: palette.base }]} edges={['top']}>
        <View style={styles.empty}>
          <Button
            label={t('common.back')}
            variant="subtle"
            size="small"
            fullWidth={false}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace((isLoggedIn || isGuest ? '/(tabs)' : '/(auth)/welcome') as Href);
              }
            }}
          />
          <AppText variant="mediumHeader">{t('profile.notFound')}</AppText>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.base }]} edges={['top']}>
      <ProfileView username={resolved} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  empty: {
    flex: 1,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
});
