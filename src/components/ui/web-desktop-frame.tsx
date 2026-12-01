import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

const DESKTOP_SHELL_MAX_WIDTH = 460;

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
  const backdropColor = palette.isDark ? '#050505' : '#E5E7EB';

  return (
    <View style={[styles.outer, { backgroundColor: backdropColor }]}>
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
});
