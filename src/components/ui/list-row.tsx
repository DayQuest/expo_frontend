import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { IconSize, MinTouch, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ListRowProps = {
  title: string;
  subtitle?: string | null;
  /** Avatar, icon, or any leading element. */
  leading?: React.ReactNode;
  /** Shorthand for a leading MaterialIcon. */
  icon?: keyof typeof MaterialIcons.glyphMap;
  /** Trailing control (button, switch, value text). */
  trailing?: React.ReactNode;
  /** Shows a chevron; implied when onPress is set and there is no trailing. */
  chevron?: boolean;
  onPress?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** One row on a `prim` surface: leading, title + subtitle, trailing. */
export function ListRow({
  title,
  subtitle,
  leading,
  icon,
  trailing,
  chevron,
  onPress,
  destructive = false,
  disabled,
  accessibilityLabel,
  style,
  testID,
}: ListRowProps) {
  const { palette } = useTheme();
  const showChevron = chevron ?? (!!onPress && !trailing);

  const content = (
    <>
      {leading ??
        (icon ? (
          <View style={[styles.iconWrap, { backgroundColor: palette.scnd }]}>
            <MaterialIcons
              name={icon}
              size={IconSize.md}
              color={destructive ? palette.dangerText : palette.header}
            />
          </View>
        ) : null)}
      <View style={styles.text}>
        <AppText variant="bigBody" tone={destructive ? 'danger' : 'header'} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="smallBody" tone="body" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {showChevron ? (
        <MaterialIcons name="chevron-right" size={IconSize.lg} color={palette.body} />
      ) : null}
    </>
  );

  const rowStyle = [
    styles.row,
    { backgroundColor: palette.prim, borderColor: palette.border },
    style,
  ];

  if (onPress) {
    return (
      <Touchable
        feedback="highlight"
        onPress={onPress}
        disabled={disabled}
        hitSlop={0}
        accessibilityLabel={accessibilityLabel ?? title}
        testID={testID}
        style={rowStyle}>
        {content}
      </Touchable>
    );
  }

  return (
    <View style={rowStyle} testID={testID}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MinTouch + Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
});
