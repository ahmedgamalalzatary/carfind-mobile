// Small shared pieces: a row of tabs or radio choices, a label/value line,
// and a switch with its label.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, Switch, View } from 'react-native';

import { tick } from '@/lib/haptics';
import { useTheme, type ColorTokens } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

/**
 * Tabs are a segmented control (the chosen one raised on a soft track, as in the first app); radio
 * choices are chips that wrap. A tab may carry a count (things going on there); two tabs share the width.
 */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  role,
}: {
  options: readonly (readonly [T, string, IconName?, number?])[];
  value: T | null;
  onChange: (v: T) => void;
  role: 'tab' | 'radio';
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  const tabs = role === 'tab';
  const halves = tabs && options.length === 2;
  return (
    <View
      accessibilityRole={tabs ? 'tablist' : 'radiogroup'}
      style={[
        { flexDirection: 'row', flexWrap: halves ? 'nowrap' : 'wrap', gap: tabs ? spacing.xs : spacing.sm },
        tabs && { backgroundColor: colors.surfaceRaised, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.xs },
      ]}
    >
      {options.map(([v, label, icon, count]) => {
        const selected = value === v;
        return (
          <Pressable
            key={String(v)}
            accessibilityRole={role}
            accessibilityState={tabs ? { selected } : { checked: selected }}
            accessibilityLabel={label}
            onPress={() => {
              if (!selected) tick.selection();
              onChange(v);
            }}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: halves ? 0 : 'auto',
              flexDirection: 'row',
              gap: spacing.xs,
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: tabs ? 44 : 40,
              paddingHorizontal: halves ? spacing.xs : spacing.md,
              paddingVertical: spacing.xs,
              borderRadius: tabs ? radius.lg + 2 : radius.sm,
              borderWidth: 1.5,
              // The first app's chosen tab has a light green edge; a chosen chip the full green.
              borderColor: selected ? (tabs ? `${colors.primary}99` : colors.primary) : tabs ? 'transparent' : colors.border,
              backgroundColor: selected ? (tabs ? colors.surface : colors.primarySoft) : tabs ? 'transparent' : colors.surface,
              boxShadow: selected && tabs ? shadows.card : undefined,
              opacity: pressed && !selected ? 0.7 : 1,
            })}
          >
            {icon ? <MaterialCommunityIcons name={icon} size={18} color={selected ? colors.primary : colors.textMuted} /> : null}
            <AppText
              variant="label"
              weight={selected ? 'bold' : 'semibold'}
              color={selected ? 'primary' : 'textMuted'}
              numberOfLines={halves ? 1 : undefined}
              adjustsFontSizeToFit={halves}
              minimumFontScale={0.8}
              style={halves ? { flexShrink: 1 } : undefined}
            >
              {label}
            </AppText>
            {count ? (
              <View style={{ minWidth: 20, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center' }}>
                <AppText variant="caption" weight="bold" color="textOnPrimary">
                  {count}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, value, color }: { label: string; value: string | number | null | undefined; color?: keyof ColorTokens }) {
  const { spacing } = useTheme();
  if (value === null || value === undefined || value === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.md }}>
      <AppText variant="label" color="textMuted">
        {label}
      </AppText>
      <AppText weight="semibold" color={color} style={{ flexShrink: 1, textAlign: 'left' }}>
        {String(value)}
      </AppText>
    </View>
  );
}

export function LabeledSwitch({
  label,
  hint,
  value,
  onChange,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  /** A line under the label: what the switch does. */
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText weight="semibold">{label}</AppText>
        {hint ? (
          <AppText variant="caption" color="textMuted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={accessibilityLabel ?? label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.primarySoft, false: colors.border }}
        thumbColor={value ? colors.primary : colors.textSubtle}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}
