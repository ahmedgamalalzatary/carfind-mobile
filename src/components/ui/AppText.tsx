import { Text, type TextProps } from 'react-native';

import { useTheme, type ColorTokens, type FontWeightName, type TypeVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TypeVariant;
  color?: keyof ColorTokens;
  weight?: FontWeightName;
  /** `end`: the far side of the line, for a value across from its label. */
  align?: 'center' | 'end';
};

/** Sizes up to body read as small text: green ones take the deeper text green. */
const SMALL: TypeVariant[] = ['caption', 'label', 'body'];

/** All text in the app: the brand font (IBM Plex Sans Arabic), the type scale and theme colours. */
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
          // React Native swaps left and right in a right-to-left app: 'right' is the far side.
          textAlign: align === 'end' ? 'right' : align,
        },
        style,
      ]}
    />
  );
}
