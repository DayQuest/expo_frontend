import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { LEGAL_DOCS, type LegalDocId } from '@/constants/legal';
import { Palette, Spacing } from '@/constants/theme';

function isLegalDocId(value: string | undefined): value is LegalDocId {
  return value === 'agb' || value === 'datenschutz';
}

export default function LegalDocumentScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const docId = isLegalDocId(doc) ? doc : null;
  const meta = docId ? LEGAL_DOCS[docId] : null;

  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [activeDocId, setActiveDocId] = useState(docId);

  if (docId !== activeDocId) {
    setActiveDocId(docId);
    setBody('');
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!meta) {
        await Promise.resolve();
        if (!cancelled) {
          setError('Unknown document.');
          setLoading(false);
        }
        return;
      }

      try {
        const response = await fetch(meta.apiPath);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = (await response.text()).trim();
        if (!text) throw new Error('Empty document');
        if (!cancelled) setBody(text);
      } catch {
        if (!cancelled) {
          setError('Could not load document.');
          setBody('');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [meta, retryCount]);

  const openWeb = async () => {
    if (!meta) return;
    await WebBrowser.openBrowserAsync(meta.webFallback);
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setBody('');
    setRetryCount((count) => count + 1);
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <Button
        label="Back"
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />
      <AppText variant="largeHeader">{meta?.title ?? 'Legal'}</AppText>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Palette.header} />
        </View>
      ) : null}

      {error ? (
        <View style={styles.center}>
          <AppText variant="normalBody" tone="body">
            {error}
          </AppText>
          <Button label="Retry" size="medium" variant="outline" onPress={retry} />
          <Button label="Open in browser" size="medium" onPress={openWeb} />
        </View>
      ) : null}

      {!loading && !error && body ? (
        <AppText variant="normalBody" tone="body" style={styles.body}>
          {body}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  center: {
    gap: Spacing.three,
    paddingVertical: Spacing.four,
  },
  body: {
    lineHeight: 22,
  },
});
