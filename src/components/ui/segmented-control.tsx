import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { FontFamily, MinTouch, Radius, Spacing, VideoOverlay } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SegmentOption<T extends string> = { key: T; label: string };

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * pill: sliding pill on a `prim` track (default, for app surfaces).
   * overlay: text tabs with an underline, for drawing over video.
   */
  variant?: 'pill' | 'overlay';
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const PAD = Spacing.one;

/** Width of each equal segment and the active pill's x offset inside a padded track. */
export function pillGeometry(
  trackWidth: number,
  count: number,
  index: number,
  pad: number,
  gap: number,
): { width: number; x: number } {
  if (trackWidth <= 0 || count <= 0) return { width: 0, x: 0 };
  const width = Math.max(0, (trackWidth - pad * 2 - gap * (count - 1)) / count);
  const clamped = Math.min(Math.max(index, 0), count - 1);
  return { width, x: clamped * (width + gap) };
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = 'pill',
  style,
  testID,
}: SegmentedControlProps<T>) {
  const { palette } = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const count = options.length;
  const isPill = variant === 'pill';

  const gap = isPill ? PAD : Spacing.three;
  const { width: segmentWidth, x: targetX } = pillGeometry(trackWidth, count, index, PAD, gap);

  const x = useSharedValue(0);
  const placed = useSharedValue(false);
  useEffect(() => {
    if (!isPill || trackWidth === 0) return;
    // Jump into place on first layout; animate on later changes.
    if (!placed.value) {
      x.value = targetX;
      placed.value = true;
    } else {
      x.value = withTiming(targetX, { duration: 200 });
    }
  }, [targetX, isPill, trackWidth, x, placed]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const onLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);

  return (
    <View
      accessibilityRole="tablist"
      testID={testID}
      onLayout={isPill ? onLayout : undefined}
      style={[
        isPill ? styles.track : styles.overlayTrack,
        isPill && { backgroundColor: palette.prim, borderColor: palette.border, gap },
        !isPill && { gap },
        style,
      ]}>
      {isPill && trackWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { width: segmentWidth, backgroundColor: palette.scnd, borderColor: palette.borderStrong },
            pillStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const active = option.key === value;
        return (
          <Touchable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            aria-selected={active}
            feedback={isPill ? 'none' : 'opacity'}
            haptic={active ? false : 'selection'}
            onPress={() => {
              if (!active) onChange(option.key);
            }}
            style={isPill ? styles.segment : styles.overlaySegment}>
            <AppText
              variant={isPill ? 'normalBody' : 'bigBody'}
              numberOfLines={1}
              style={[
                active && styles.activeLabel,
                isPill
                  ? { color: active ? palette.header : palette.body }
                  : { color: active ? VideoOverlay.text : VideoOverlay.textMuted },
              ]}>
              {option.label}
            </AppText>
            {!isPill ? (
              <View
                style={[
                  styles.underline,
                  { backgroundColor: active ? VideoOverlay.text : 'transparent' },
                ]}
              />
            ) : null}
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    padding: PAD,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    minHeight: MinTouch - PAD * 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.pill,
  },
  activeLabel: {
    fontFamily: FontFamily.semiBold,
  },
  overlayTrack: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  overlaySegment: {
    minHeight: MinTouch,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  underline: {
    width: 20,
    height: 2,
    borderRadius: Radius.pill,
  },
});
