import { Pressable, View } from 'react-native';

import { AppText, Icon, type IconName } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { toneColors, useTheme, type Tone } from '@/theme';

export type Kpi<T extends string> = { value: T; label: string; about: string; count: number; icon: IconName; tone: Exclude<Tone, 'neutral'> };

/** The first app's counters over a list. Each is its filter too: the chosen one is tinted in its colour. */
export function KpiTiles<T extends string>({ items, value, onChange }: { items: Kpi<T>[]; value: T; onChange: (value: T) => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {items.map((k) => {
        const selected = k.value === value;
        const { strong, soft } = toneColors(colors, k.tone);
        return (
          <Pressable
            key={k.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${k.label}: ${formatNumber(k.count)}`}
            onPress={() => {
              tick.selection();
              onChange(k.value);
            }}
            style={({ pressed }) => ({
              flexGrow: 1,
              // Two in a row on a phone, so no word is cut.
              flexBasis: '45%',
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1.5,
              borderColor: selected ? strong : colors.border,
              backgroundColor: selected ? soft : colors.surface,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Icon name={k.icon} size={18} color={k.tone} />
              <AppText variant="label" weight="bold" style={{ flex: 1 }}>
                {k.label}
              </AppText>
              <AppText variant="title" weight="bold" style={{ color: strong }}>
                {formatNumber(k.count)}
              </AppText>
            </View>
            <AppText variant="caption" color="textMuted">
              {k.about}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
