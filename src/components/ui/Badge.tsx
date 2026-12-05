import { View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';

export type BadgeTone = 'default' | 'danger' | 'success' | 'warning';

/** A small label on a card: status, read-only, active reference. */
export function Badge({ text, tone = 'default' }: { text: string; tone?: BadgeTone }) {
  const { colors, radius, spacing } = useTheme();
  const look = {
    default: { background: colors.background, border: colors.border, text: 'textMuted' },
    danger: { background: colors.dangerSoft, border: colors.danger, text: 'danger' },
    success: { background: colors.successSoft, border: colors.success, text: 'success' },
    warning: { background: colors.warningSoft, border: colors.warning, text: 'warning' },
  } as const;
  const { background, border, text: color } = look[tone];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xxs,
        borderRadius: radius.pill,
        backgroundColor: background,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <AppText variant="caption" color={color}>
        {text}
      </AppText>
    </View>
  );
}
