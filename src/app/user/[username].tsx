import { useLocalSearchParams } from 'expo-router';

import { ProfileView } from '@/components/profile/profile-view';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState } from '@/components/ui/state-view';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';
import { buildProfileMeta, useWebMeta } from '@/lib/web-seo';

export default function UserProfileScreen() {
  const { t } = useI18n();
  const { username } = useLocalSearchParams<{ username: string | string[] }>();
  const resolved = firstParam(username).trim();

  useWebMeta(resolved ? buildProfileMeta({ username: resolved }) : null);

  if (!resolved) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState icon="person-off" title={t('profile.notFound')} />
      </Screen>
    );
  }

  // ProfileView owns its safe area and background.
  return <ProfileView username={resolved} />;
}
