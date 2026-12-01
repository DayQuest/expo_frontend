import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';
import { getExpoVideo } from '@/lib/native/expo-video';

function NativeLocalPreview({ uri }: { uri: string }) {
  const { useVideoPlayer, VideoView } = getExpoVideo()!;
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });

  return <VideoView style={styles.fill} player={player} contentFit="cover" nativeControls />;
}

/** Local file preview — safe when ExpoVideo native module is missing. */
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

  if (!getExpoVideo()) {
    return (
      <View style={[styles.fill, styles.fallback, { backgroundColor: palette.scnd }]}>
        <AppText variant="normalBody" tone="body">
          {t('preview.needsDevClient')}
        </AppText>
        <AppText variant="smallBody" tone="body">
          {t('preview.canStillPublish')}
        </AppText>
      </View>
    );
  }

  return <NativeLocalPreview uri={uri} />;
}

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
