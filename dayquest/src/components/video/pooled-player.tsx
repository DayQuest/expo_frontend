import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getExpoVideo } from '@/lib/native/expo-video';

type PooledPlayerProps = {
  uri: string;
  thumbnailUrl?: string;
  active: boolean;
  onSingleTap: () => void;
  onDoubleTap: () => void;
};

function NativePooledPlayer({
  uri,
  active,
  onSingleTap,
  onDoubleTap,
}: Omit<PooledPlayerProps, 'thumbnailUrl'>) {
  const expoVideo = getExpoVideo()!;
  const { useVideoPlayer, VideoView } = expoVideo;
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
  });
  const lastTap = useRef(0);

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);

  return (
    <Pressable
      style={styles.fill}
      onPress={() => {
        const now = Date.now();
        if (now - lastTap.current < 280) {
          onDoubleTap();
          lastTap.current = 0;
          return;
        }
        lastTap.current = now;
        setTimeout(() => {
          if (lastTap.current === now) {
            onSingleTap();
            if (player.playing) player.pause();
            else player.play();
          }
        }, 280);
      }}>
      <VideoView style={styles.fill} player={player} contentFit="cover" nativeControls={false} />
    </Pressable>
  );
}

/** Renders expo-video when native module exists; otherwise thumbnail placeholder. */
export function PooledPlayer({
  uri,
  thumbnailUrl,
  active,
  onSingleTap,
  onDoubleTap,
}: PooledPlayerProps) {
  if (!getExpoVideo()) {
    return (
      <View style={styles.fill}>
        <Image
          source={{ uri: thumbnailUrl || uri }}
          style={styles.fill}
          contentFit="cover"
        />
      </View>
    );
  }

  return (
    <NativePooledPlayer
      uri={uri}
      active={active}
      onSingleTap={onSingleTap}
      onDoubleTap={onDoubleTap}
    />
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
  },
});
