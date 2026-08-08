import { Text, type TextProps, type TextStyle } from 'react-native';

import {
  FontFamily,
  letterSpacing,
  Palette,
  Typography,
  type TypographyVariant,
} from '@/constants/theme';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  tone?: 'header' | 'body' | 'inverse';
};

const toneColor: Record<NonNullable<AppTextProps['tone']>, string> = {
  header: Palette.header,
  body: Palette.body,
  inverse: Palette.primaryButtonText,
};

export function AppText({
  variant = 'normalBody',
  tone = 'header',
  style,
  ...rest
}: AppTextProps) {
  const token = Typography[variant];
  const baseStyle: TextStyle = {
    ...token,
    color: toneColor[tone],
    letterSpacing: letterSpacing(token.fontSize),
  };

  return <Text style={[baseStyle, style]} {...rest} />;
}

export { FontFamily };
