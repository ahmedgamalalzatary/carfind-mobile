import { Text, type TextProps } from 'react-native';

import { useTheme, type ColorTokens, type TypeVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TypeVariant;
  color?: keyof ColorTokens;
  weight?: 'regular' | 'bold';
  align?: 'auto' | 'center' | 'left' | 'right';
};

/** All text in the app: the Changa font, the type scale and theme colours. */
export function AppText({ variant = 'body', color = 'text', weight = 'regular', align, style, ...rest }: AppTextProps) {
  const theme = useTheme();
  return (
    <Text
      {...rest}
      style={[
        theme.type[variant],
        {
          fontFamily: theme.fontFamily,
          color: theme.colors[color],
          fontWeight: weight === 'bold' ? '700' : '400',
          writingDirection: 'rtl',
          textAlign: align,
        },
        style,
      ]}
    />
  );
}
