import { Pressable, View } from 'react-native';

import { AppText, Badge, Button, Divider, Icon, IconButton } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

export type PickerColumn = {
  value: string;
  label: string;
  /** Always shown: ticked and cannot be taken off. */
  locked?: boolean;
  /** The server suggested it. */
  suggested?: boolean;
};

type Props = {
  title: string;
  columns: PickerColumn[];
  selected: string[];
  onChange: (selected: string[]) => void;
  open: boolean;
  onToggle: () => void;
  /** Shown instead of the list when there is nothing to pick. */
  empty?: string;
  /** A line under the list. */
  note?: string;
};

/** The first app's folding list of columns: a count beside the title, two columns of ticks, all / none. */
export function ColumnPicker({ title, columns, selected, onChange, open, onToggle, empty, note }: Props) {
  const { colors, radius, spacing } = useTheme();
  const free = columns.filter((c) => !c.locked);
  const count = columns.length - free.length + free.filter((c) => selected.includes(c.value)).length;

  const set = (values: string[]) => {
    tick.light();
    onChange(values);
  };
  const toggle = () => {
    tick.light();
    onToggle();
  };

  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }}
      >
        <AppText variant="label" weight="bold" style={{ flexShrink: 1 }}>
          {title}
        </AppText>
        <Badge text={`${count} / ${columns.length}`} tone="primary" />
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={22} color="textMuted" />
        </View>
      </Pressable>

      {open ? (
        <>
          <Divider />
          {columns.length === 0 ? (
            <AppText variant="caption" color="textMuted" style={{ padding: spacing.md }}>
              {empty}
            </AppText>
          ) : (
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xs }}>
                {columns.map((c) => {
                  const on = c.locked || selected.includes(c.value);
                  return (
                    <Pressable
                      key={c.value}
                      accessibilityRole="checkbox"
                      accessibilityLabel={c.label}
                      accessibilityState={{ checked: on, disabled: Boolean(c.locked) }}
                      disabled={c.locked}
                      onPress={() => {
                        tick.selection();
                        onChange(on ? selected.filter((v) => v !== c.value) : [...selected, c.value]);
                      }}
                      style={{ width: '50%', minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingEnd: spacing.xs }}
                    >
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 5,
                          borderWidth: 1.5,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderColor: c.locked ? colors.textSubtle : on ? colors.primary : colors.textSubtle,
                          backgroundColor: c.locked ? colors.textSubtle : on ? colors.primary : 'transparent',
                        }}
                      >
                        {on ? <Icon name="check" size={14} color="textOnPrimary" /> : null}
                      </View>
                      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs }}>
                        <AppText variant="caption" weight={on ? 'bold' : 'regular'} color={on ? 'text' : 'textMuted'}>
                          {c.label}
                        </AppText>
                        {c.locked ? <Badge text="أساسي" /> : c.suggested ? <Badge text="تلقائي" tone="success" /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {note ? (
                <AppText variant="caption" color="warning">
                  {note}
                </AppText>
              ) : null}
              <Divider />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Button label="تحديد الكل" icon="select-all" size="sm" variant="ghost" onPress={() => set(free.map((c) => c.value))} />
                <IconButton icon="chevron-up" label="طي القائمة" onPress={toggle} />
                <Button label="إلغاء الكل" icon="grid-off" size="sm" variant="ghost" onPress={() => set([])} />
              </View>
            </View>
          )}
        </>
      ) : null}
    </View>
  );
}
