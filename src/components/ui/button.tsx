import { MaterialIcons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import {
  ButtonSize,
  FontFamily,
  letterSpacing,
  Radius,
  type ButtonSizeName,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ButtonVariant = 'primary' | 'outline' | 'success' | 'danger' | 'subtle';

export type ButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSizeName;
  icon?: keyof typeof MaterialIcons.glyphMap;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  variant = 'primary',
  size = 'large',
  icon,
  iconPosition = 'left',
  loading = false,
  fullWidth = true,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const { palette } = useTheme();
  const sizeToken = ButtonSize[size];

  const variantStyles: Record<
    ButtonVariant,
    { backgroundColor: string; borderColor: string; textColor: string }
  > = {
    primary: {
      backgroundColor: palette.primaryButton,
      borderColor: palette.primaryButton,
      textColor: palette.primaryButtonText,
    },
    outline: {
      backgroundColor: 'transparent',
      borderColor: palette.borderStrong,
      textColor: palette.header,
    },
    success: {
      backgroundColor: palette.success,
      borderColor: palette.success,
      textColor: palette.onSemanticButton,
    },
    danger: {
      backgroundColor: palette.danger,
      borderColor: palette.danger,
      textColor: palette.onSemanticButton,
    },
    subtle: {
      backgroundColor: palette.scnd,
      borderColor: palette.scnd,
      textColor: palette.header,
    },
  };

  const colors = variantStyles[variant];
  const isDisabled = disabled || loading;
  const iconColor = colors.textColor;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        {
          paddingVertical: sizeToken.paddingVertical,
          paddingHorizontal: sizeToken.paddingHorizontal,
          gap: sizeToken.gap,
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'center',
        },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={iconColor} />
      ) : (
        <View style={[styles.content, { gap: sizeToken.gap }]}>
          {icon && iconPosition === 'left' ? (
            <MaterialIcons name={icon} size={sizeToken.iconSize} color={iconColor} />
          ) : null}
          <AppText
            style={{
              fontSize: sizeToken.fontSize,
              lineHeight: sizeToken.lineHeight,
              fontFamily: FontFamily.semiBold,
              letterSpacing: letterSpacing(sizeToken.fontSize),
              color: iconColor,
            }}>
            {label}
          </AppText>
          {icon && iconPosition === 'right' ? (
            <MaterialIcons name={icon} size={sizeToken.iconSize} color={iconColor} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
