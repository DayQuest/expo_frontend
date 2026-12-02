import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MinTouch, Radius, VideoOverlay } from '@/constants/theme';
import { useI18n } from '@/lib/i18n';

type PooledPlayerProps = {
  uri: string;
  thumbnailUrl?: string;
  active: boolean;
  onSingleTap: () => void;
  onDoubleTap: () => void;
};

/** Web HTML5 video player with muted autoplay, visibility pause, and mute toggle. */
export function PooledPlayer({
  uri,
  thumbnailUrl,
  active,
  onSingleTap,
  onDoubleTap,
}: PooledPlayerProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTap = useRef(0);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const syncPlayback = () => {
      const visible = typeof document === 'undefined' || !document.hidden;
      if (active && visible) {
        void el.play().catch(() => {});
      } else {
        el.pause();
      }
    };

    syncPlayback();

    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [active, uri]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  return (
    <View style={styles.fill}>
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
              const el = videoRef.current;
              if (!el) return;
              if (el.paused) void el.play().catch(() => {});
              else el.pause();
            }
          }, 280);
        }}>
        <video
          ref={videoRef}
          src={uri}
          poster={thumbnailUrl}
          playsInline
          loop
          muted={muted}
          preload="metadata"
          style={videoStyle}
        />
      </Pressable>

      <Pressable
        onPress={(e) => {
          e.stopPropagation();
          setMuted((prev) => !prev);
        }}
        accessibilityLabel={muted ? t('video.unmuteLabel') : t('video.muteLabel')}
        style={styles.muteButton}>
        <MaterialIcons
          name={muted ? 'volume-off' : 'volume-up'}
          size={22}
          color={VideoOverlay.text}
          style={styles.iconShadow}
        />
      </Pressable>
    </View>
  );
}

const videoStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  backgroundColor: VideoOverlay.background,
  pointerEvents: 'none',
};

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
  },
  muteButton: {
    position: 'absolute',
    // Same row as the feed tabs, so it reads as part of the top bar instead of a floating blob.
    top: 6,
    right: 8,
    zIndex: 15,
    width: MinTouch,
    height: MinTouch,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconShadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
});
