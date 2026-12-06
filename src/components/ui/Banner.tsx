import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { toneColors, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import type { IconName } from './Icon';

export type BannerProps = {
  tone: 'danger' | 'warning' | 'success' | 'info';
  message: string;
  /** Extra lines under the message (tips). */
  details?: string[];
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
};

const ICONS: Record<BannerProps['tone'], IconName> = {
  danger: 'alert-octagon-outline',
  warning: 'alert-outline',
  success: 'check-circle-outline',
  info: 'information-outline',
};

/** A full-width notice under the header: subscription, no internet, GPS off. */
export function Banner({ tone, message, details, action, onDismiss }: BannerProps) {
  const { colors, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);

  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: soft,
        borderBottomWidth: 1,
        borderBottomColor: `${strong}40`,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm + 2,
        gap: spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <MaterialCommunityIcons name={ICONS[tone]} size={20} color={strong} />
        <AppText variant="label" weight="semibold" style={{ flex: 1 }}>
          {message}
        </AppText>
        {onDismiss ? (
          <Pressable accessibilityRole="button" accessibilityLabel="إخفاء التنبيه" onPress={onDismiss} hitSlop={12}>
            <MaterialCommunityIcons name="close" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {details?.map((line) => (
        <AppText key={line} variant="caption" color="textMuted" style={{ paddingStart: spacing.xl + spacing.xxs }}>
          {`• ${line}`}
        </AppText>
      ))}
      {action ? (
        <View style={{ alignItems: 'flex-start', paddingStart: spacing.xl + spacing.xxs }}>
          <Button label={action.label} onPress={action.onPress} size="sm" variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}
