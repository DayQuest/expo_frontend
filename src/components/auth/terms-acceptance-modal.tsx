import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Touchable } from '@/components/ui/touchable';
import { LEGAL_DOCS, type LegalDocId } from '@/constants/legal';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

/** Blocking prompt shown when the terms changed and must be re-accepted. */
export function TermsAcceptanceModal() {
  const { t } = useI18n();
  const { termsAcceptanceRequired, acceptTerms } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  // This dialog blocks the app, so a pushed /legal route would open *behind* it.
  // Open the document in the browser instead, which shows above the dialog.
  const openDoc = (doc: LegalDocId) => {
    void WebBrowser.openBrowserAsync(LEGAL_DOCS[doc].webFallback);
  };

  return (
    <Sheet
      visible={termsAcceptanceRequired}
      onClose={() => {}}
      dismissible={false}
      placement="center"
      title={t('termsUpdate.title')}
      description={t('termsUpdate.body')}>
      <View style={styles.legalRow}>
        <Touchable accessibilityRole="link" onPress={() => openDoc('agb')}>
          <AppText variant="normalBody" style={styles.legalLink}>
            {t('auth.termsOfService')}
          </AppText>
        </Touchable>
        <AppText variant="normalBody" tone="body">
          {t('auth.termsAnd')}
        </AppText>
        <Touchable accessibilityRole="link" onPress={() => openDoc('datenschutz')}>
          <AppText variant="normalBody" style={styles.legalLink}>
            {t('auth.privacyPolicy')}
          </AppText>
        </Touchable>
      </View>

      {error ? (
        <AppText variant="smallBody" tone="danger">
          {error}
        </AppText>
      ) : null}

      <Button label={t('termsUpdate.accept')} loading={busy} onPress={() => void onAccept()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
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
