import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { FontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const AvatarSize = {
  sm: 40,
  md: 44,
  lg: 72,
  xl: 84,
} as const;

export type AvatarProps = {
  /** Image URL; when missing or it fails to load, initials are shown. */
  uri?: string | null;
  /** Used for the initials fallback and the accessibility label. */
  name?: string | null;
  size?: keyof typeof AvatarSize | number;
  /** Small element pinned to the bottom-right corner (edit badge, status). */
  badge?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function initials(name?: string | null): string {
  const clean = (name ?? '').replace(/^@/, '').trim();
  if (!clean) return '?';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : clean.slice(0, 2);
  return letters.toUpperCase();
}

export function Avatar({ uri, name, size = 'md', badge, style }: AvatarProps) {
  const { palette } = useTheme();
  const px = typeof size === 'number' ? size : AvatarSize[size];
  // Remember which URL failed, so a new URL gets a fresh attempt.
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const circle = { width: px, height: px, borderRadius: px / 2 };
  const showImage = !!uri && failedUri !== uri;

  return (
    <View
      accessible={!!name}
      accessibilityRole="image"
      accessibilityLabel={name ?? undefined}
      style={[circle, style]}>
      <View
        style={[
          styles.fill,
          circle,
          { backgroundColor: palette.scnd, borderColor: palette.border },
        ]}>
        {showImage ? (
          <Image
            source={{ uri }}
            style={circle}
            contentFit="cover"
            transition={150}
            onError={() => setFailedUri(uri ?? null)}
          />
        ) : (
          <AppText
            style={{
              fontFamily: FontFamily.semiBold,
              fontSize: Math.round(px * 0.36),
              lineHeight: Math.round(px * 0.44),
              color: palette.body,
            }}>
            {initials(name)}
          </AppText>
        )}
      </View>
      {badge ? <View style={styles.badge}>{badge}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
  },
});
