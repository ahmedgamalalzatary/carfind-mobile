import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { toneColors, useTheme, type ColorTokens, type Tone } from '@/theme';

import { AppText } from './AppText';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * One icon in a theme colour. Decorative: the text next to it carries the meaning. `palette` is for an icon
 * on a fill that is light in both themes.
 */
export function Icon({ name, size = 20, color = 'text', palette }: { name: IconName; size?: number; color?: keyof ColorTokens; palette?: ColorTokens }) {
  const { colors } = useTheme();
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={(palette ?? colors)[color]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/** An icon on a soft rounded square in its tone: the first app's mark in front of rows and sections. */
export function IconTile({ name, tone = 'primary', size = 40, round = false }: { name: IconName; tone?: Tone; size?: number; round?: boolean }) {
  const { colors, radius } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : radius.sm + 2,
        backgroundColor: soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons
        name={name}
        size={Math.round(size * 0.52)}
        color={strong}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </View>
  );
}

/** A title with its icon tile, an optional line under it and something at the end (a badge, a button). */
export function SectionHeader({
  title,
  subtitle,
  icon,
  tone = 'primary',
  trailing,
  plain = false,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  tone?: Tone;
  trailing?: ReactNode;
  /** Not a heading: a row's own name. */
  plain?: boolean;
}) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      {icon ? <IconTile name={icon} tone={tone} /> : null}
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText weight="bold" accessibilityRole={plain ? undefined : 'header'}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="textMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

/** A round icon-only button; the label is read out by screen readers and is its test name. */
export function IconButton({
  icon,
  label,
  onPress,
  tone = 'neutral',
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  tone?: Tone;
  disabled?: boolean;
}) {
  const { colors, touchTarget } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const size = touchTarget - 8;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: soft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <MaterialCommunityIcons name={icon} size={20} color={strong} />
    </Pressable>
  );
}
