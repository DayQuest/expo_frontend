import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Palette } from '@/constants/theme';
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
  if (!uri) {
    return (
      <View style={[styles.fill, styles.fallback]}>
        <AppText variant="normalBody" tone="body">
          No video selected
        </AppText>
      </View>
    );
  }

  if (!getExpoVideo()) {
    return (
      <View style={[styles.fill, styles.fallback]}>
        <AppText variant="normalBody" tone="body">
          Video preview needs a rebuilt Dev Client (expo-video).
        </AppText>
        <AppText variant="smallBody" tone="body">
          You can still publish this file.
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
    backgroundColor: Palette.scnd,
    gap: 8,
    padding: 16,
  },
});
