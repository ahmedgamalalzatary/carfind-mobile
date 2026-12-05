import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

export type BannerProps = {
  tone: 'danger' | 'warning' | 'success' | 'info';
  message: string;
  /** Extra lines under the message (tips). */
  details?: string[];
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
};

/** A full-width notice under the header: subscription, no internet, GPS off. */
export function Banner({ tone, message, details, action, onDismiss }: BannerProps) {
  const { colors, spacing } = useTheme();
  const palette = {
    danger: { background: colors.dangerSoft, edge: colors.danger },
    warning: { background: colors.warningSoft, edge: colors.warning },
    success: { background: colors.successSoft, edge: colors.success },
    info: { background: colors.primarySoft, edge: colors.primary },
  }[tone];

  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: palette.background,
        borderStartWidth: 4,
        borderStartColor: palette.edge,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        gap: spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText style={{ flex: 1 }}>{message}</AppText>
        {onDismiss ? (
          <Pressable accessibilityRole="button" accessibilityLabel="إخفاء التنبيه" onPress={onDismiss} hitSlop={12}>
            <AppText color="textMuted" weight="bold">
              ✕
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {details?.map((line) => (
        <AppText key={line} variant="label" color="textMuted">
          {`• ${line}`}
        </AppText>
      ))}
      {action ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Button label={action.label} onPress={action.onPress} size="sm" variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}
