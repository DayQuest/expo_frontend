import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { IconSize, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';

/**
 * Pull-to-refresh for any ScrollView / FlatList: pass the result as `refreshControl`.
 * Native gets the platform RefreshControl. On web, react-native-web wraps the scroll
 * view in whatever element `refreshControl` is, so we hand it our own touch-driven one.
 */
export function useRefreshControl(refreshing: boolean, onRefresh: () => void) {
  const { palette } = useTheme();
  if (Platform.OS === 'web') {
    // The cast satisfies the RefreshControl prop type; RN-web only clones it.
    return (
      <WebPullToRefresh refreshing={refreshing} onRefresh={onRefresh} />
    ) as unknown as React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
  }
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={palette.header}
      colors={[palette.header]}
      progressBackgroundColor={palette.prim}
    />
  );
}

const INDICATOR = 40;
/** Pull distance (after resistance) that triggers a refresh. */
const THRESHOLD = 72;
const MAX_PULL = 120;
/** Where the content rests while a refresh runs. */
const REST = 56;
const RESISTANCE = 0.5;
const EASE = '240ms cubic-bezier(0.2, 0.8, 0.2, 1)';

type NodeRef = React.RefObject<View | null>;

/** On web a View ref is its DOM element. */
const domNode = (ref: NodeRef) => ref.current as unknown as HTMLElement | null;

/** Moves content + indicator directly on the DOM so dragging stays at 60fps. */
function applyPull(
  contentRef: NodeRef,
  indicatorRef: NodeRef,
  iconRef: NodeRef,
  distance: number,
  animate: boolean,
) {
  const content = domNode(contentRef);
  const indicator = domNode(indicatorRef);
  const icon = domNode(iconRef);
  const transition = animate ? `transform ${EASE}, opacity ${EASE}` : 'none';
  if (content) {
    content.style.transition = transition;
    content.style.transform = distance > 0 ? `translateY(${distance}px)` : '';
  }
  if (indicator) {
    indicator.style.transition = transition;
    indicator.style.opacity = String(Math.min(1, distance / (THRESHOLD * 0.6)));
    const scale = 0.6 + 0.4 * Math.min(1, distance / THRESHOLD);
    indicator.style.transform = `translateY(${distance - INDICATOR - 8}px) scale(${scale})`;
  }
  if (icon) {
    icon.style.transition = animate ? `transform ${EASE}` : 'none';
    icon.style.transform = `rotate(${(distance / THRESHOLD) * 270}deg)`;
  }
}

type WebPullProps = {
  refreshing: boolean;
  onRefresh: () => void;
  /** Injected by react-native-web's ScrollView. */
  style?: StyleProp<ViewStyle>;
  /** Injected by react-native-web's ScrollView: the scroll view itself. */
  children?: React.ReactNode;
};

/** Web-only: drag down at the top of the list to refresh (touch devices). */
export function WebPullToRefresh({ refreshing, onRefresh, style, children }: WebPullProps) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const contentRef = useRef<View>(null);
  const indicatorRef = useRef<View>(null);
  const iconRef = useRef<View>(null);
  const onRefreshRef = useRef(onRefresh);
  const refreshingRef = useRef(refreshing);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    refreshingRef.current = refreshing;
    applyPull(contentRef, indicatorRef, iconRef, refreshing ? REST : 0, true);
  }, [refreshing]);

  useEffect(() => {
    const content = domNode(contentRef);
    if (!content) return;
    const setPull = (distance: number, animate: boolean) =>
      applyPull(contentRef, indicatorRef, iconRef, distance, animate);
    const scroller = () => content.firstElementChild as HTMLElement | null;
    // Stop the browser's own overscroll / pull-to-reload from fighting ours.
    const sc = scroller();
    if (sc) sc.style.overscrollBehaviorY = 'contain';

    let startY: number | null = null;
    let distance = 0;
    let crossed = false;

    const onStart = (e: TouchEvent) => {
      const el = scroller();
      if (refreshingRef.current || !el || el.scrollTop > 0 || e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      distance = 0;
      crossed = false;
    };

    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      const el = scroller();
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || !el || el.scrollTop > 0) {
        if (distance > 0) setPull(0, false);
        distance = 0;
        if (el && el.scrollTop > 0) startY = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      distance = Math.min(MAX_PULL, dy * RESISTANCE);
      if (!crossed && distance >= THRESHOLD) {
        crossed = true;
        haptic('selection');
      } else if (crossed && distance < THRESHOLD) {
        crossed = false;
      }
      setPull(distance, false);
    };

    const onEnd = () => {
      if (startY === null) return;
      startY = null;
      if (distance >= THRESHOLD) {
        setPull(REST, true);
        onRefreshRef.current();
        // If the screen never flips `refreshing` on, don't leave the list hanging.
        setTimeout(() => {
          if (!refreshingRef.current) setPull(0, true);
        }, 80);
      } else {
        setPull(0, true);
      }
      distance = 0;
    };

    content.addEventListener('touchstart', onStart, { passive: true });
    content.addEventListener('touchmove', onMove, { passive: false });
    content.addEventListener('touchend', onEnd);
    content.addEventListener('touchcancel', onEnd);
    return () => {
      content.removeEventListener('touchstart', onStart);
      content.removeEventListener('touchmove', onMove);
      content.removeEventListener('touchend', onEnd);
      content.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  return (
    <View style={[styles.root, style]}>
      <View
        ref={indicatorRef}
        pointerEvents="none"
        accessibilityLabel={refreshing ? t('common.refresh') : undefined}
        style={[
          styles.indicator,
          { backgroundColor: palette.prim, borderColor: palette.border, opacity: 0 },
        ]}>
        {refreshing ? (
          <ActivityIndicator size="small" color={palette.header} />
        ) : (
          <View ref={iconRef}>
            <MaterialIcons name="refresh" size={IconSize.md} color={palette.header} />
          </View>
        )}
      </View>
      <View ref={contentRef} style={styles.content}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  content: {
    flex: 1,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    zIndex: 2,
    width: INDICATOR,
    height: INDICATOR,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
