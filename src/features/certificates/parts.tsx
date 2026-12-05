// Small pieces the certificate screens share: a row of tabs or radio choices, a label/value line,
// and a switch with its label.
import { Pressable, Switch, View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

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
  const { colors, radius, spacing } = useTheme();
  return (
    <View accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {options.map(([v, label]) => {
        const selected = value === v;
        return (
          <Pressable
            key={String(v)}
            accessibilityRole={role}
            accessibilityState={role === 'tab' ? { selected } : { checked: selected }}
            accessibilityLabel={label}
            onPress={() => onChange(v)}
            style={{
              flexGrow: 1,
              alignItems: 'center',
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primarySoft : colors.surface,
            }}
          >
            <AppText variant="label" weight="bold" color={selected ? 'primary' : 'textMuted'}>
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
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
      <AppText color="textMuted">{label}</AppText>
      <AppText weight="bold" style={{ flexShrink: 1, textAlign: 'left' }}>
        {String(value)}
      </AppText>
    </View>
  );
}

export function LabeledSwitch({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText>{label}</AppText>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.border }}
      />
    </View>
  );
}
