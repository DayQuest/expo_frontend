import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { Touchable } from '@/components/ui/touchable';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CardProps = ViewProps & {
  /** Makes the whole card pressable with highlight feedback. */
  onPress?: () => void;
  accessibilityLabel?: string;
  padding?: number;
  style?: StyleProp<ViewStyle>;
};

/** The standard raised surface: `prim` on `base`, hairline border, card radius. */
export function Card({ onPress, padding = Spacing.four, style, children, ...rest }: CardProps) {
  const { palette } = useTheme();
  const surface = [
    styles.card,
    { backgroundColor: palette.prim, borderColor: palette.border, padding },
    style,
  ];

  if (onPress) {
    return (
      <Touchable feedback="highlight" onPress={onPress} style={surface} {...rest}>
        {children}
      </Touchable>
    );
  }

  return (
    <View style={surface} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
  },
});
