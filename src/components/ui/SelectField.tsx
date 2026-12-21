import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { SelectRow } from './Layout';
import { Sheet } from './Sheet';

export type SelectFieldProps<T extends string | number> = {
  /** A small line over the chosen value; also the title of the list. */
  label: string;
  /** For screen readers, when several fields share a label. */
  accessibilityLabel?: string;
  options: { value: T; label: string; hint?: string; icon?: IconName }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
};

/** One choice out of a list that opens from the bottom: the first app's drop-down. */
export function SelectField<T extends string | number>({ label, accessibilityLabel, options, value, onChange, disabled }: SelectFieldProps<T>) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityValue={{ text: chosen?.label }}
        accessibilityState={{ disabled: Boolean(disabled), expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: touchTarget + 8,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderRadius: radius.sm + 2,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.input,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color="textMuted">
            {label}
          </AppText>
          <AppText variant="label" weight="bold" numberOfLines={1}>
            {chosen?.label ?? '—'}
          </AppText>
        </View>
        <Icon name="menu-down" size={24} color="textMuted" />
      </Pressable>
      <Sheet visible={open} title={accessibilityLabel ?? label} onClose={() => setOpen(false)}>
        <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
          {options.map((o) => (
            <SelectRow
              key={o.value}
              label={o.label}
              subtitle={o.hint}
              icon={o.icon ?? 'table-column'}
              selected={o.value === value}
              onPress={() => {
                tick.selection();
                setOpen(false);
                onChange(o.value);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
