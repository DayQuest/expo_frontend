import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

export function TermsAcceptanceModal() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const { termsAcceptanceRequired, acceptTerms } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!termsAcceptanceRequired) return null;

  const onAccept = async () => {
    setBusy(true);
    setError(null);
    try {
      const ok = await acceptTerms();
      if (!ok) setError(t('termsUpdate.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View style={[styles.backdrop, { backgroundColor: palette.backdrop }]}>
        <View style={[styles.sheet, { backgroundColor: palette.prim }]}>
          <AppText variant="mediumHeader">{t('termsUpdate.title')}</AppText>
          <AppText variant="normalBody" tone="body">
            {t('termsUpdate.body')}
          </AppText>

          <View style={styles.legalRow}>
            <Pressable onPress={() => router.push('/legal/agb' as unknown as Href)}>
              <AppText variant="smallBody" style={styles.legalLink}>
                {t('auth.termsOfService')}
              </AppText>
            </Pressable>
            <AppText variant="smallBody" tone="body">
              {t('auth.termsAnd')}
            </AppText>
            <Pressable onPress={() => router.push('/legal/datenschutz' as unknown as Href)}>
              <AppText variant="smallBody" style={styles.legalLink}>
                {t('auth.privacyPolicy')}
              </AppText>
            </Pressable>
          </View>

          {error ? (
            <AppText variant="smallBody" tone="danger">
              {error}
            </AppText>
          ) : null}

          <Button label={t('termsUpdate.accept')} loading={busy} onPress={() => void onAccept()} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.one,
  },
  legalLink: {
    textDecorationLine: 'underline',
  },
});
