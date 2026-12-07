import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { formatNumber } from '@/lib/format';
import { toneColors, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

/**
 * A count with its label and icon, as the first app's KPI tiles. Read as one item: "label: value".
 */
export function StatTile({ label, value, icon, tone = 'neutral' }: { label: string; value: number; icon?: IconName; tone?: Tone }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${formatNumber(value)}`}
      style={{
        flexGrow: 1,
        flexBasis: 96,
        alignItems: 'center',
        gap: spacing.xxs,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: tone === 'neutral' ? colors.border : `${strong}40`,
        backgroundColor: tone === 'neutral' ? colors.surface : soft,
      }}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={20} color={strong} /> : null}
      <AppText variant="title" weight="heavy" style={{ color: tone === 'neutral' ? colors.text : strong }}>
        {formatNumber(value)}
      </AppText>
      <AppText variant="caption" weight="semibold" color="textMuted" align="center" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/** A wrapping row of stat tiles. */
export function StatGrid({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}

/** A person's mark: an account icon on a soft green circle, with a dot for active (green) or stopped (red). */
export function Avatar({ active, size = 46 }: { active?: boolean; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name="account" size={Math.round(size * 0.55)} color={colors.primary} />
      </View>
      {active !== undefined ? (
        <View
          style={{
            position: 'absolute',
            bottom: -2,
            end: -2,
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: active ? colors.success : colors.danger,
            borderWidth: 2,
            borderColor: colors.surface,
          }}
        />
      ) : null}
    </View>
  );
}

/** A person at the top of a page: the avatar, name, email, and badges (role, group, state). */
export function PersonHero({ name, email, active, children }: { name: string; email?: string | null; active?: boolean; children?: React.ReactNode }) {
  const { colors, radius, spacing, shadows } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.lg,
        padding: spacing.lg,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: `${colors.primary}40`,
        backgroundColor: colors.surface,
        boxShadow: shadows.card,
      }}
    >
      <Avatar active={active} size={68} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <AppText variant="title" weight="bold">
          {name}
        </AppText>
        {email ? (
          <AppText variant="label" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
            {email}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>{children}</View>
      </View>
    </View>
  );
}
