import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import type { VideoEdit } from '@/lib/edit';

import { formatClock } from './recorder-shared';

export const EDIT_ACCENT = '#FFD60A';
const HANDLE_W = 16;
const BAR_H = 56;

type Edge = 'start' | 'end';

type EditTimelineProps = {
  duration: number;
  edit: VideoEdit;
  /** Index of the part whose edges can be dragged. */
  selected: number;
  /** Playback position in source seconds. */
  position: number;
  onSelect: (index: number) => void;
  onSeek: (seconds: number) => void;
  onEdgeMove: (index: number, edge: Edge, seconds: number) => void;
  onScrubStart: (kind: 'seek' | Edge) => void;
  onScrubEnd: (kind: 'seek' | Edge) => void;
};

type Latest = React.RefObject<EditTimelineProps & { width: number }>;

/**
 * The whole source clip as one bar. Kept parts are light blocks, cut-out parts
 * stay dark; the selected part has yellow handles. Tap or drag the bar to scrub.
 */
export function EditTimeline(props: EditTimelineProps) {
  const { duration, edit, selected, position } = props;
  const { t } = useI18n();
  const [width, setWidth] = useState(0);

  const latest = useRef({ ...props, width });
  useEffect(() => {
    latest.current = { ...props, width };
  });

  const scrubPan = usePan(createScrubPan, latest);
  const startPan = usePan(createStartPan, latest);
  const endPan = usePan(createEndPan, latest);

  const track = Math.max(0, width - HANDLE_W * 2);
  const x = (s: number) => HANDLE_W + (duration > 0 ? (s / duration) * track : 0);
  const sel = edit.segments[selected];

  return (
    <View
      style={styles.bar}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityLabel={t('edit.timelineA11y', { count: edit.segments.length })}
      {...scrubPan.panHandlers}>
      <View pointerEvents="none" style={[styles.source, { left: HANDLE_W, right: HANDLE_W }]} />

      {edit.segments.map((s, i) => (
        <View
          key={`${s.start}-${i}`}
          pointerEvents="none"
          style={[
            styles.segment,
            i === selected ? styles.segmentSelected : null,
            { left: x(s.start) + 1, width: Math.max(2, x(s.end) - x(s.start) - 2) },
          ]}
        />
      ))}

      <View
        pointerEvents="none"
        style={[styles.playhead, { left: x(Math.min(Math.max(position, 0), duration)) - 1 }]}
      />

      {sel ? (
        <>
          <View
            {...startPan.panHandlers}
            hitSlop={{ top: 12, bottom: 12, left: 14, right: 6 }}
            accessibilityRole="adjustable"
            accessibilityLabel={t('edit.startHandle', { time: formatClock(sel.start) })}
            style={[styles.handle, styles.handleLeft, { left: x(sel.start) - HANDLE_W }]}>
            <View style={styles.grip} />
          </View>
          <View
            {...endPan.panHandlers}
            hitSlop={{ top: 12, bottom: 12, left: 6, right: 14 }}
            accessibilityRole="adjustable"
            accessibilityLabel={t('edit.endHandle', { time: formatClock(sel.end) })}
            style={[styles.handle, styles.handleRight, { left: x(sel.end) }]}>
            <View style={styles.grip} />
          </View>
        </>
      ) : null}
    </View>
  );
}

/** One PanResponder per factory for the component's lifetime; it reads props through `latest`. */
function usePan(factory: (latest: Latest) => ReturnType<typeof PanResponder.create>, latest: Latest) {
  return useMemo(() => factory(latest), [factory, latest]);
}

const createStartPan = (latest: Latest) => createEdgePan('start', latest);
const createEndPan = (latest: Latest) => createEdgePan('end', latest);

const secondsAt = (latest: Latest, px: number) => {
  const { width, duration } = latest.current;
  const track = width - HANDLE_W * 2;
  if (track <= 0 || duration <= 0) return 0;
  return Math.min(Math.max(((px - HANDLE_W) / track) * duration, 0), duration);
};

/** Plain factories (not hooks): handlers only run on touch, never during render. */
function createScrubPan(latest: Latest) {
  let originX = 0;
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      originX = e.nativeEvent.locationX;
      latest.current.onScrubStart('seek');
      latest.current.onSeek(secondsAt(latest, originX));
    },
    onPanResponderMove: (_e, g) => {
      latest.current.onSeek(secondsAt(latest, originX + g.dx));
    },
    onPanResponderRelease: (_e, g) => {
      const t = secondsAt(latest, originX + g.dx);
      const { edit, selected, onSelect, onScrubEnd } = latest.current;
      const i = edit.segments.findIndex((s) => t >= s.start && t <= s.end);
      if (i >= 0 && i !== selected) {
        haptic('selection');
        onSelect(i);
      }
      onScrubEnd('seek');
    },
    onPanResponderTerminate: () => latest.current.onScrubEnd('seek'),
  });
}

function createEdgePan(edge: Edge, latest: Latest) {
  let origin = 0;
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    // Don't let the scrub bar or the page steal a sideways drag.
    onStartShouldSetPanResponderCapture: () => false,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      const { edit, selected, onScrubStart } = latest.current;
      const s = edit.segments[selected];
      origin = s ? s[edge] : 0;
      haptic('selection');
      onScrubStart(edge);
    },
    onPanResponderMove: (_e, g) => {
      const { width, duration, selected, onEdgeMove } = latest.current;
      const track = width - HANDLE_W * 2;
      if (track <= 0 || duration <= 0) return;
      onEdgeMove(selected, edge, origin + (g.dx / track) * duration);
    },
    onPanResponderRelease: () => latest.current.onScrubEnd(edge),
    onPanResponderTerminate: () => latest.current.onScrubEnd(edge),
  });
}

const styles = StyleSheet.create({
  bar: {
    height: BAR_H,
    justifyContent: 'center',
  },
  source: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    borderRadius: Radius.small,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  segment: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  segmentSelected: {
    top: 2,
    bottom: 2,
    borderRadius: 0,
    borderTopWidth: 3,
    borderBottomWidth: 3,
    borderColor: EDIT_ACCENT,
    backgroundColor: 'rgba(255, 214, 10, 0.18)',
  },
  playhead: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  handle: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: HANDLE_W,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: EDIT_ACCENT,
  },
  handleLeft: {
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
  },
  handleRight: {
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
  },
  grip: {
    width: 3,
    height: 18,
    borderRadius: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
});
