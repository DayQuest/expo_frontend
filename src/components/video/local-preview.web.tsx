import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { VideoOverlay } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';

/** Web HTML5 video preview for local object-URL files before upload. */
export function LocalVideoPreview({ uri }: { uri: string }) {
  const { palette } = useTheme();
  const { t } = useI18n();

  if (!uri) {
    return (
      <View style={[styles.fill, styles.fallback, { backgroundColor: palette.scnd }]}>
        <AppText variant="normalBody" tone="body">
          {t('preview.noVideo')}
        </AppText>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <video src={uri} controls playsInline loop muted style={videoStyle} />
    </View>
  );
}

const videoStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  backgroundColor: VideoOverlay.background,
};

const styles = StyleSheet.create({
  fill: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
});
