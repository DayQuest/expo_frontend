import { MaterialIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton, Touchable } from '@/components/ui/touchable';
import { IconSize, Radius, Spacing, VideoOverlay } from '@/constants/theme';
import { useI18n } from '@/lib/i18n';

import { formatClock, MAX_RECORD_SECONDS } from './recorder-shared';

const RECORD_RED = '#FF3B30';

type RecorderControlsProps = {
  questTitle?: string;
  ready: boolean;
  recording: boolean;
  paused?: boolean;
  elapsed: number;
  canFlip: boolean;
  onFlip: () => void;
  onToggle: () => void;
  /** null when this device can't pause a recording: the button is hidden. */
  onPauseToggle?: (() => void) | null;
  onClose: () => void;
  /** Only shown when the current camera has a torch. */
  torch?: { on: boolean; onToggle: () => void } | null;
  error?: string | null;
};

/** Overlay drawn on top of the camera preview: close, timer, record, flip. */
export function RecorderControls({
  questTitle,
  ready,
  recording,
  paused = false,
  elapsed,
  canFlip,
  onFlip,
  onToggle,
  onPauseToggle,
  onClose,
  torch,
  error,
}: RecorderControlsProps) {
  const { t } = useI18n();
  const progress = Math.min(1, elapsed / MAX_RECORD_SECONDS);

  return (
    <SafeAreaView style={StyleSheet.absoluteFill} edges={['top', 'bottom']} pointerEvents="box-none">
      <View style={[styles.progressTrack, { opacity: recording ? 1 : 0 }]}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>

      <View style={styles.topRow}>
        <IconButton
          icon="close"
          color={VideoOverlay.text}
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={styles.scrimBtn}
        />
        {recording ? (
          <View style={[styles.pill, styles.timerPill]} accessibilityLiveRegion="polite">
            {paused ? (
              <MaterialIcons name="pause" size={14} color={VideoOverlay.text} />
            ) : (
              <RecDot />
            )}
            <AppText variant="smallBody" style={[styles.overlayText, styles.timerText]}>
              {paused ? `${t('recorder.paused')} · ` : ''}
              {formatClock(elapsed)} / {formatClock(MAX_RECORD_SECONDS)}
            </AppText>
          </View>
        ) : questTitle ? (
          <View style={[styles.pill, styles.titlePill]}>
            <AppText variant="smallBody" numberOfLines={1} style={styles.overlayText}>
              {questTitle}
            </AppText>
          </View>
        ) : (
          <View />
        )}
        {torch ? (
          <IconButton
            icon={torch.on ? 'flash-on' : 'flash-off'}
            color={VideoOverlay.text}
            accessibilityLabel={t('recorder.torch')}
            accessibilityState={{ checked: torch.on }}
            onPress={torch.onToggle}
            style={styles.scrimBtn}
          />
        ) : (
          <View style={styles.spacer} />
        )}
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        {error ? (
          <View style={[styles.pill, styles.errorPill]}>
            <AppText variant="smallBody" style={styles.overlayText}>
              {error}
            </AppText>
          </View>
        ) : !recording ? (
          <AppText variant="smallBody" style={styles.hint}>
            {t('recorder.hint', { time: formatClock(MAX_RECORD_SECONDS) })}
          </AppText>
        ) : null}
        <View style={styles.bottomRow}>
          {recording && onPauseToggle ? (
            <IconButton
              icon={paused ? 'play-arrow' : 'pause'}
              color={VideoOverlay.text}
              accessibilityLabel={paused ? t('recorder.resume') : t('recorder.pause')}
              onPress={onPauseToggle}
              style={[styles.scrimBtn, styles.flipBtn]}
            />
          ) : (
            <View style={styles.spacer} />
          )}
          <RecordButton recording={recording} disabled={!ready} onPress={onToggle} />
          {canFlip ? (
            <IconButton
              icon="flip-camera-ios"
              color={VideoOverlay.text}
              accessibilityLabel={t('recorder.flip')}
              disabled={recording}
              onPress={onFlip}
              style={[styles.scrimBtn, styles.flipBtn, recording && styles.dimmed]}
            />
          ) : (
            <View style={styles.spacer} />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

/** White ring with a red dot that morphs into a rounded square while recording. */
function RecordButton({
  recording,
  disabled,
  onPress,
}: {
  recording: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(recording ? 1 : 0, { duration: 180 }));
  }, [p, recording]);
  const innerStyle = useAnimatedStyle(() => {
    const size = interpolate(p.value, [0, 1], [64, 30]);
    return {
      width: size,
      height: size,
      borderRadius: interpolate(p.value, [0, 1], [32, 8]),
    };
  });

  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={recording ? t('recorder.stop') : t('recorder.start')}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={[styles.recordRing, disabled && styles.dimmed]}>
      <Animated.View style={[styles.recordInner, innerStyle]} />
    </Touchable>
  );
}

function RecDot() {
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(withRepeat(withSequence(withTiming(0.25, { duration: 500 }), withTiming(1, { duration: 500 })), -1));
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.recDot, style]} />;
}

/** Full-screen message on black, e.g. for missing permissions. */
export function RecorderMessage({
  icon,
  title,
  body,
  action,
  onClose,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <SafeAreaView style={styles.messageRoot} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <IconButton
          icon="close"
          color={VideoOverlay.text}
          accessibilityLabel={t('common.close')}
          onPress={onClose}
        />
      </View>
      <View style={styles.messageBody}>
        {icon}
        <AppText variant="mediumHeader" style={[styles.overlayText, styles.center]}>
          {title}
        </AppText>
        {body ? (
          <AppText variant="normalBody" style={[styles.muted, styles.center]}>
            {body}
          </AppText>
        ) : null}
        {action ? (
          <Button label={action.label} fullWidth={false} onPress={action.onPress} />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  progressTrack: {
    height: 3,
    marginHorizontal: Spacing.three,
    marginTop: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: VideoOverlay.scrim,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: RECORD_RED,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  scrimBtn: {
    backgroundColor: VideoOverlay.scrim,
  },
  spacer: {
    width: 48,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: Radius.pill,
    backgroundColor: VideoOverlay.scrim,
  },
  titlePill: {
    flexShrink: 1,
  },
  timerPill: {
    minWidth: 120,
    justifyContent: 'center',
  },
  timerText: {
    fontVariant: ['tabular-nums'],
  },
  errorPill: {
    backgroundColor: 'rgba(255, 59, 48, 0.85)',
    marginHorizontal: Spacing.four,
  },
  overlayText: {
    color: VideoOverlay.text,
  },
  muted: {
    color: VideoOverlay.textMuted,
  },
  center: {
    textAlign: 'center',
  },
  hint: {
    color: VideoOverlay.text,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  recDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: RECORD_RED,
  },
  bottom: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.five,
  },
  flipBtn: {
    width: 48,
    height: 48,
  },
  dimmed: {
    opacity: 0.4,
  },
  recordRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 4,
    borderColor: VideoOverlay.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordInner: {
    backgroundColor: RECORD_RED,
  },
  messageRoot: {
    flex: 1,
    backgroundColor: VideoOverlay.background,
  },
  messageBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.five,
  },
});

export const RECORDER_ICON_SIZE = IconSize.xl;
