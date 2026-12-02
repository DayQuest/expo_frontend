import { MaterialIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';

type StateBaseProps = {
  style?: StyleProp<ViewStyle>;
  /** Tighter spacing for use inside cards and sheets. */
  compact?: boolean;
};

export type EmptyStateProps = StateBaseProps & {
  icon?: keyof typeof MaterialIcons.glyphMap;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
};

/** Nothing here yet — a real message, never a bare line of grey text. */
export function EmptyState({ icon = 'inbox', title, body, action, style, compact }: EmptyStateProps) {
  const { palette } = useTheme();
  return (
    <View style={[styles.wrap, compact && styles.compact, style]}>
      <View style={[styles.iconWrap, { backgroundColor: palette.prim, borderColor: palette.border }]}>
        <MaterialIcons name={icon} size={IconSize.lg} color={palette.body} />
      </View>
      <AppText variant="bigBody" style={styles.center}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="normalBody" tone="body" style={styles.center}>
          {body}
        </AppText>
      ) : null}
      {action ? (
        <Button
          label={action.label}
          variant="outline"
          size="medium"
          fullWidth={false}
          onPress={action.onPress}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

export type ErrorStateProps = StateBaseProps & {
  message?: string | null;
  onRetry?: () => void;
  /** Shows a spinner in the retry button while the retry is in flight. */
  retrying?: boolean;
};

/** Load failed: says so, and offers a retry that visibly does something. */
export function ErrorState({ message, onRetry, retrying = false, style, compact }: ErrorStateProps) {
  const { palette } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.wrap, compact && styles.compact, style]} accessibilityRole="alert">
      <View style={[styles.iconWrap, { backgroundColor: palette.prim, borderColor: palette.border }]}>
        <MaterialIcons name="cloud-off" size={IconSize.lg} color={palette.body} />
      </View>
      <AppText variant="normalBody" tone="body" style={styles.center}>
        {message || t('common.loadFailed')}
      </AppText>
      {onRetry ? (
        <Button
          label={t('common.retry')}
          variant="outline"
          size="medium"
          icon="refresh"
          fullWidth={false}
          loading={retrying}
          onPress={onRetry}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

/** Pulsing placeholder block. Compose into skeleton rows/cards. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius = Radius.field,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useTheme();
  const opacity = useSharedValue(0.5);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width, height, borderRadius: radius, borderCurve: 'continuous', backgroundColor: palette.scnd },
        animated,
        style,
      ]}
    />
  );
}

/** Placeholder list of avatar rows, used while a list's first page loads. */
export function SkeletonList({ rows = 5, style }: { rows?: number; style?: StyleProp<ViewStyle> }) {
  const { palette } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.list, style]} accessible accessibilityLabel={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          style={[styles.skeletonRow, { backgroundColor: palette.prim, borderColor: palette.border }]}>
          <Skeleton width={44} height={44} radius={Radius.pill} />
          <View style={styles.skeletonText}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="35%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.six,
    paddingHorizontal: Spacing.four,
  },
  compact: {
    paddingVertical: Spacing.four,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  center: {
    textAlign: 'center',
  },
  action: {
    marginTop: Spacing.two,
  },
  list: {
    gap: Spacing.two,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  skeletonText: {
    flex: 1,
    gap: Spacing.two,
  },
});
