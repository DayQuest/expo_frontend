import { Image } from 'expo-image';
import { StyleSheet, type StyleProp, type ImageStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

const LOGO = require('@/assets/images/brand/logo.png');
/**
 * Rounded DayQuest mark, rasterized at 2x from Flutter `assets/logo.svg`
 * (viewBox 666×323; same shape as dashboard `logo-vector.svg`).
 */
const ASPECT = 666 / 323;

type BrandLogoProps = {
  /** Rendered height in dp; width follows the asset's aspect ratio. */
  height?: number;
  style?: StyleProp<ImageStyle>;
};

/**
 * DayQuest wordmark, tinted to the current header color so it stays
 * monochrome in Light, Dark and OLED (same as Flutter's srcIn color filter).
 */
export function BrandLogo({ height = 32, style }: BrandLogoProps) {
  const { palette } = useTheme();
  return (
    <Image
      source={LOGO}
      tintColor={palette.header}
      contentFit="contain"
      accessibilityRole="image"
      accessibilityLabel="DayQuest"
      style={[styles.logo, { height, width: height * ASPECT }, style]}
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    alignSelf: 'flex-start',
  },
});
