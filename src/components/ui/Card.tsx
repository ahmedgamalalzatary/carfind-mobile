import { View, type ViewProps } from 'react-native';

import { useTheme } from '@/theme';

export type CardProps = ViewProps & {
  /** A status shown as the card's edge: wanted (danger), clean or done (success), needs a look (warning). */
  tone?: 'default' | 'danger' | 'success' | 'warning';
};

export function Card({ tone = 'default', style, ...rest }: CardProps) {
  const { colors, radius, spacing, shadows } = useTheme();
  const edge = tone === 'default' ? colors.border : colors[tone];
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderWidth: tone === 'default' ? 1 : 1.5,
          borderColor: edge,
          padding: spacing.lg,
          gap: spacing.md,
          boxShadow: shadows.card,
        },
        style,
      ]}
    />
  );
}
