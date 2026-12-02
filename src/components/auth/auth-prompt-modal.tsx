import { router } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

/** "Sign in to do this" prompt raised by requireAuth() anywhere in the app. */
export function AuthPromptModal() {
  const { authPromptReason, dismissAuthPrompt } = useAuth();
  const { t } = useI18n();

  return (
    <Sheet
      visible={authPromptReason !== null}
      onClose={dismissAuthPrompt}
      title={t('guest.actionRequiredTitle')}
      description={authPromptReason || t('guest.actionRequiredBody')}>
      <Button
        label={t('auth.logIn')}
        onPress={() => {
          dismissAuthPrompt();
          router.push('/(auth)/login');
        }}
      />
      <Button
        label={t('auth.register')}
        variant="outline"
        onPress={() => {
          dismissAuthPrompt();
          router.push('/(auth)/register');
        }}
      />
      <Button
        label={t('common.cancel')}
        variant="subtle"
        size="medium"
        onPress={dismissAuthPrompt}
      />
    </Sheet>
  );
}
