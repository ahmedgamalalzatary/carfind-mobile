import { Text, type TextProps } from 'react-native';

import { useTheme, type ColorTokens, type FontWeightName, type TypeVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TypeVariant;
  color?: keyof ColorTokens;
  weight?: FontWeightName;
  align?: 'auto' | 'center' | 'left' | 'right';
};

/** Sizes up to body read as small text: green ones take the deeper text green. */
const SMALL: TypeVariant[] = ['caption', 'label', 'body'];

/** All text in the app: the Changa font, the type scale and theme colours. */
export function AppText({ variant = 'body', color = 'text', weight = 'regular', align, style, ...rest }: AppTextProps) {
  const theme = useTheme();
  const shown = color === 'primary' && SMALL.includes(variant) ? 'primaryText' : color;
  return (
    <Text
      {...rest}
      style={[
        theme.type[variant],
        {
          // Each weight is its own font file; fontWeight stays normal so the phone does not fake bold on top.
          fontFamily: theme.fonts[weight],
          fontWeight: 'normal',
          color: theme.colors[shown],
          writingDirection: 'rtl',
          textAlign: align,
        },
        style,
      ]}
    />
  );
}
