import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { formatNumber } from '@/lib/format';
import { toneColors, useTheme, type ColorTokens, type Tone } from '@/theme';

import { AppText } from './AppText';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';

/**
 * A count with its label and icon, as the first app's KPI tiles. Read as one item: "label: value".
 * `slim` tiles share one row on the plain card colour; `glow` lights the edge of one worth a look.
 */
export function StatTile({
  label,
  value,
  icon,
  tone = 'neutral',
  slim = false,
  glow = false,
}: {
  label: string;
  /** A count, or a word for a state. */
  value: number | string;
  icon?: IconName;
  tone?: Tone;
  slim?: boolean;
  glow?: boolean;
}) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const shown = typeof value === 'number' ? formatNumber(value) : value;
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${shown}`}
      style={{
        flexGrow: 1,
        flexBasis: slim ? 0 : 96,
        alignItems: 'center',
        gap: spacing.xxs,
        paddingVertical: slim ? spacing.sm : spacing.md,
        paddingHorizontal: slim ? spacing.xs : spacing.sm,
        borderRadius: radius.lg,
        borderWidth: glow ? 1.5 : 1,
        borderColor: glow ? `${strong}99` : slim || tone === 'neutral' ? colors.border : `${strong}40`,
        backgroundColor: slim || tone === 'neutral' ? colors.surface : soft,
        boxShadow: glow ? `0px 2px 8px 0px ${strong}26` : undefined,
      }}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={20} color={strong} /> : null}
      <AppText
        variant="title"
        weight="heavy"
        numberOfLines={slim ? 1 : undefined}
        adjustsFontSizeToFit={slim}
        style={{ color: tone === 'neutral' ? colors.text : strong }}
      >
        {shown}
      </AppText>
      <AppText variant="caption" weight="semibold" color="textMuted" align="center" numberOfLines={1} adjustsFontSizeToFit={slim} minimumFontScale={0.8}>
        {label}
      </AppText>
    </View>
  );
}

/** A large number (or a word) on its own card, two in a row: an overview page. */
export function OverviewTile({ icon, color, value, label, about }: { icon: IconName; color: keyof ColorTokens; value: string; label: string; about?: string }) {
  const { spacing } = useTheme();
  return (
    <Card accessible accessibilityLabel={about ? `${label}: ${value}، ${about}` : `${label}: ${value}`} style={{ flex: 1, gap: spacing.xs }}>
      <Icon name={icon} size={26} color={color} />
      <AppText variant="headline" weight="bold">
        {value}
      </AppText>
      <AppText variant={about ? 'label' : 'caption'} weight={about ? 'semibold' : 'regular'} color={about ? 'text' : 'textMuted'}>
        {label}
      </AppText>
      {about ? (
        <AppText variant="caption" color="textMuted">
          {about}
        </AppText>
      ) : null}
    </Card>
  );
}

/** A wrapping row of stat tiles. */
export function StatGrid({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}

/** A person's mark: an icon on a soft green circle, with a dot for active; all red once stopped. */
export function Avatar({ active, size = 46, icon = 'account' }: { active?: boolean; size?: number; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: active === false ? colors.dangerSoft : colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name={icon} size={Math.round(size * 0.55)} color={active === false ? colors.danger : colors.primary} />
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
export function PersonHero({ name, email, active, icon, children }: { name: string; email?: string | null; active?: boolean; icon?: IconName; children?: React.ReactNode }) {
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
        borderColor: colors.border,
        backgroundColor: colors.surface,
        // The first app's card: a raised corner fading into the card colour.
        backgroundImage: `linear-gradient(135deg, ${colors.surfaceRaised}, ${colors.surface})`,
        boxShadow: shadows.card,
      }}
    >
      <Avatar active={active} size={68} icon={icon} />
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
