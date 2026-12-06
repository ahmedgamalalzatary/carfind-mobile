// Small shared pieces: a row of tabs or radio choices, a label/value line,
// and a switch with its label.
import { Pressable, Switch, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';

/**
 * Tabs are a segmented control (the chosen one raised on a soft track, as in the first app); radio
 * choices are chips that wrap.
 */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  role,
}: {
  options: readonly (readonly [T, string])[];
  value: T | null;
  onChange: (v: T) => void;
  role: 'tab' | 'radio';
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  const tabs = role === 'tab';
  return (
    <View
      accessibilityRole={tabs ? 'tablist' : 'radiogroup'}
      style={[
        { flexDirection: 'row', flexWrap: 'wrap', gap: tabs ? spacing.xs : spacing.sm },
        tabs && { backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.xs },
      ]}
    >
      {options.map(([v, label]) => {
        const selected = value === v;
        return (
          <Pressable
            key={String(v)}
            accessibilityRole={role}
            accessibilityState={tabs ? { selected } : { checked: selected }}
            accessibilityLabel={label}
            onPress={() => onChange(v)}
            style={({ pressed }) => ({
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 40,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
              borderRadius: tabs ? radius.sm : radius.pill,
              borderWidth: 1.5,
              borderColor: selected ? colors.primary : tabs ? 'transparent' : colors.border,
              backgroundColor: selected ? (tabs ? colors.surface : colors.primarySoft) : tabs ? 'transparent' : colors.surface,
              boxShadow: selected && tabs ? shadows.card : undefined,
              opacity: pressed && !selected ? 0.7 : 1,
            })}
          >
            <AppText variant="label" weight={selected ? 'bold' : 'semibold'} color={selected ? 'primary' : 'textMuted'}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  const { spacing } = useTheme();
  if (value === null || value === undefined || value === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.md }}>
      <AppText variant="label" color="textMuted">
        {label}
      </AppText>
      <AppText weight="semibold" style={{ flexShrink: 1, textAlign: 'left' }}>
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
}: {
  label: string;
  /** A line under the label: what the switch does. */
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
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
        accessibilityLabel={label}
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
