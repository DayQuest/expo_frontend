import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { ErrorState, Skeleton } from '@/components/ui/state-view';
import {
  getLegalDocUrl,
  getLegalOfflineFallback,
  LEGAL_DOCS,
  type LegalDocId,
} from '@/constants/legal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

function resolveLegalDocId(value: string | undefined): LegalDocId | null {
  if (value === 'agb' || value === 'datenschutz' || value === 'imprint') {
    return value;
  }
  if (value === 'impressum') {
    return 'imprint';
  }
  return null;
}

export default function LegalDocumentScreen() {
  const { palette } = useTheme();
  const { language, t } = useI18n();
  const params = useLocalSearchParams<{ doc?: string | string[] }>();
  const rawDoc = firstParam(params.doc);
  const docId = resolveLegalDocId(rawDoc);
  const meta = docId ? LEGAL_DOCS[docId] : null;

  const [body, setBody] = useState('');
  const [usingFallback, setUsingFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${docId ?? ''}:${language}`;
  const [activeRequestKey, setActiveRequestKey] = useState(requestKey);

  if (requestKey !== activeRequestKey) {
    setActiveRequestKey(requestKey);
    setBody('');
    setUsingFallback(false);
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!docId || !meta) {
        await Promise.resolve();
        if (!cancelled) {
          setError(t('legal.unknownDoc'));
          setLoading(false);
        }
        return;
      }

      try {
        const response = await fetch(getLegalDocUrl(docId, language));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = (await response.text()).trim();
        if (!text) throw new Error('Empty document');
        if (!cancelled) {
          setBody(text);
          setUsingFallback(false);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          const fallback = getLegalOfflineFallback(docId, language);
          if (fallback) {
            setBody(fallback);
            setUsingFallback(true);
            setError(null);
          } else {
            setError(t('legal.loadError'));
            setBody('');
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [docId, language, meta, retryCount, t]);

  const openWeb = async () => {
    if (!meta) return;
    await WebBrowser.openBrowserAsync(meta.webFallback);
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setUsingFallback(false);
    setBody('');
    setRetryCount((count) => count + 1);
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <ScreenHeader title={meta ? t(meta.titleKey) : t('legal.titleFallback')} />

      {loading ? (
        <View style={styles.center}>
          <Skeleton width="90%" />
          <Skeleton width="100%" />
          <Skeleton width="75%" />
          <Skeleton width="95%" />
        </View>
      ) : null}

      {error ? (
        <View style={styles.center}>
          <ErrorState compact message={error} onRetry={retry} />
          <Button
            label={t('legal.openInBrowser')}
            icon="open-in-new"
            variant="subtle"
            size="medium"
            onPress={openWeb}
          />
        </View>
      ) : null}

      {!loading && !error && usingFallback ? (
        <View
          style={[
            styles.offlineCard,
            { backgroundColor: palette.prim, borderColor: palette.border },
          ]}>
          <AppText variant="smallBody" tone="body">
            {t('legal.offlineNotice')}
          </AppText>
          <View style={styles.offlineActions}>
            <Button
              label={t('common.retry')}
              size="small"
              variant="outline"
              fullWidth={false}
              onPress={retry}
            />
            <Button
              label={t('legal.openInBrowser')}
              size="small"
              variant="subtle"
              fullWidth={false}
              onPress={openWeb}
            />
          </View>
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
  offlineCard: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  offlineActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  body: {
    lineHeight: 22,
  },
});
