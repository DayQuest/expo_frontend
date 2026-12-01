import { Text, type TextProps, type TextStyle } from 'react-native';

import {
  FontFamily,
  letterSpacing,
  Typography,
  type TypographyVariant,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  tone?: 'header' | 'body' | 'inverse' | 'danger' | 'success';
};

export function AppText({
  variant = 'normalBody',
  tone = 'header',
  style,
  ...rest
}: AppTextProps) {
  const { palette } = useTheme();
  const token = Typography[variant];

  const colorMap: Record<NonNullable<AppTextProps['tone']>, string> = {
    header: palette.header,
    body: palette.body,
    inverse: palette.primaryButtonText,
    danger: palette.dangerText,
    success: palette.successText,
  };

  const baseStyle: TextStyle = {
    ...token,
    color: colorMap[tone],
    letterSpacing: letterSpacing(token.fontSize),
  };

  return <Text style={[baseStyle, style]} {...rest} />;
}

export { FontFamily };
