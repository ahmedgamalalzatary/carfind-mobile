import { View, type ViewProps } from 'react-native';

import { useTheme } from '@/theme';

export type CardProps = ViewProps & {
  /** Coloured edge for a status: wanted (danger) or clean (success). */
  tone?: 'default' | 'danger' | 'success' | 'warning';
};

export function Card({ tone = 'default', style, ...rest }: CardProps) {
  const { colors, radius, spacing } = useTheme();
  const edge = tone === 'default' ? colors.border : colors[tone];
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          borderStartWidth: tone === 'default' ? 1 : 4,
          borderStartColor: edge,
          padding: spacing.lg,
          gap: spacing.sm,
        },
        style,
      ]}
    />
  );
}
