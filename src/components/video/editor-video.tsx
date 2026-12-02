import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { VideoOverlay } from '@/constants/theme';
import { playbackJump } from '@/lib/edit';
import { useI18n } from '@/lib/i18n';
import { getExpoVideo } from '@/lib/native/expo-video';

import type { EditorVideoProps } from './editor-video-shared';

type Player = { currentTime: number; muted: boolean; play: () => void; pause: () => void };

// Mutations live outside the component so the hook-returned player isn't
// "modified during render" as far as the React compiler can tell.
function seekTo(player: Player, seconds: number) {
  player.currentTime = seconds;
}
function setMuted(player: Player, muted: boolean) {
  player.muted = muted;
}

/** Edit-aware player on expo-video (iOS / Android). */
export function EditorVideo(props: EditorVideoProps) {
  const { t } = useI18n();
  if (!getExpoVideo()) {
    return (
      <View style={[styles.fill, styles.fallback]}>
        <AppText variant="smallBody" style={styles.fallbackText}>
          {t('preview.needsDevClient')}
        </AppText>
      </View>
    );
  }
  return <NativeEditorVideo {...props} />;
}

function NativeEditorVideo({
  uri,
  edit,
  playing,
  scrubbing = false,
  seek,
  onDuration,
  onTime,
  onPlayingChange,
}: EditorVideoProps) {
  const { useVideoPlayer, VideoView } = getExpoVideo()!;
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.05;
  });

  const latest = useRef({ edit, scrubbing, playing, onDuration, onTime, onPlayingChange });
  useEffect(() => {
    latest.current = { edit, scrubbing, playing, onDuration, onTime, onPlayingChange };
  });

  useEffect(() => {
    const subs = [
      player.addListener('sourceLoad', ({ duration }) => {
        if (duration > 0) latest.current.onDuration?.(duration);
      }),
      player.addListener('timeUpdate', ({ currentTime }) => {
        latest.current.onTime?.(currentTime);
        const { edit: e, scrubbing: s } = latest.current;
        if (!e || s) return;
        const jump = playbackJump(e, currentTime);
        if (jump != null) seekTo(player, jump);
      }),
      player.addListener('playToEnd', () => {
        const e = latest.current.edit;
        seekTo(player, e?.segments[0]?.start ?? 0);
        if (latest.current.playing) player.play();
      }),
      player.addListener('playingChange', ({ isPlaying }) => latest.current.onPlayingChange?.(isPlaying)),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, [player]);

  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);

  useEffect(() => {
    setMuted(player, Boolean(edit?.muted));
  }, [player, edit?.muted]);

  useEffect(() => {
    if (seek) seekTo(player, seek.t);
  }, [player, seek]);

  return <VideoView style={styles.fill} player={player} contentFit="cover" nativeControls={false} />;
}

const styles = StyleSheet.create({
  fill: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: VideoOverlay.background,
  },
  fallbackText: {
    color: VideoOverlay.textMuted,
    textAlign: 'center',
  },
});
