import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

const DESKTOP_SHELL_MAX_WIDTH = 460;

/** DOM id of the layer web sheets portal into (see sheet.web.tsx). */
export const WEB_OVERLAY_ROOT_ID = 'dq-overlay-root';

/**
 * Constrains the Web app to a centered mobile viewport on wide desktop screens
 * while remaining a transparent pass-through on native platforms.
 */
export function WebDesktopFrame({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const { palette } = useTheme();

  if (Platform.OS !== 'web') {
    return <>{children}</>;
  }

  const isWide = width > DESKTOP_SHELL_MAX_WIDTH;

  return (
    <View style={[styles.outer, { backgroundColor: palette.shell }]}>
      <View
        style={[
          styles.inner,
          { backgroundColor: palette.base },
          isWide && {
            borderLeftWidth: StyleSheet.hairlineWidth,
            borderRightWidth: StyleSheet.hairlineWidth,
            borderColor: palette.border,
          },
        ]}>
        {children}
        <View nativeID={WEB_OVERLAY_ROOT_ID} pointerEvents="box-none" style={styles.overlay} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: DESKTOP_SHELL_MAX_WIDTH,
    overflow: 'hidden',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
  },
});
