import { router } from 'expo-router';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

export function AuthPromptModal() {
  const { authPromptReason, dismissAuthPrompt } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const visible = authPromptReason !== null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={dismissAuthPrompt}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
        onPress={dismissAuthPrompt}>
        <Pressable
          style={[styles.sheet, { backgroundColor: palette.prim }]}
          onPress={(e) => e.stopPropagation()}>
          <View style={[styles.handle, { backgroundColor: palette.body }]} />
          <AppText variant="mediumHeader">{t('guest.actionRequiredTitle')}</AppText>
          <AppText variant="normalBody" tone="body">
            {authPromptReason || t('guest.actionRequiredBody')}
          </AppText>
          <Button
            label={t('auth.logIn')}
            variant="primary"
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
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: Spacing.one,
  },
});
