import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, RefreshControl, ScrollView, View, type RefreshControlProps } from 'react-native';

import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { pageWindow } from '@/lib/pagination';
import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Badge } from './Badge';
import type { IconName } from './Icon';

export type PaginationBarProps = {
  /** 1-based, as the backend's paged lists. */
  page: number;
  totalPages: number;
  totalCount?: number;
  /** What is counted: "24 مهمة". */
  itemLabel?: string;
  onChange: (page: number) => void;
  disabled?: boolean;
};

const SIZE = 34;

/** One square key of the bar: a page number, a jump to the first or last page, previous or next. */
function Key({
  label,
  accessibilityLabel,
  icon,
  iconAfter = false,
  current = false,
  enabled,
  onPress,
}: {
  label?: string;
  accessibilityLabel: string;
  icon?: IconName;
  iconAfter?: boolean;
  current?: boolean;
  enabled: boolean;
  onPress: () => void;
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  const ink = current ? colors.textOnPrimary : enabled ? colors.text : colors.textSubtle;
  const mark = icon ? <MaterialCommunityIcons name={icon} size={16} color={enabled || current ? (current ? ink : colors.primary) : colors.textSubtle} /> : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !enabled, selected: current }}
      disabled={!enabled}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        minWidth: SIZE,
        height: SIZE,
        paddingHorizontal: label && icon ? spacing.md : spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
        borderRadius: radius.sm - 2,
        borderWidth: current ? 1.5 : 1,
        borderColor: current ? colors.primary : colors.border,
        backgroundColor: current ? colors.primary : pressed ? colors.primarySoft : colors.surfaceRaised,
        opacity: enabled || current ? 1 : 0.5,
        boxShadow: current ? shadows.float : undefined,
      })}
    >
      {iconAfter ? null : mark}
      {label ? (
        <AppText variant="caption" weight="bold" style={{ color: ink }}>
          {label}
        </AppText>
      ) : null}
      {iconAfter ? mark : null}
    </Pressable>
  );
}

/** The first app's page bar: "صفحة 2 من 5" and the count, then first, previous, page numbers, next, last. Hidden for one page. */
export function PaginationBar({ page, totalPages, totalCount, itemLabel = 'عنصر', onChange, disabled = false }: PaginationBarProps) {
  const { colors, radius, spacing } = useTheme();
  if (totalPages <= 1) return null;
  const canBack = !disabled && page > 1;
  const canOn = !disabled && page < totalPages;
  const jumps = totalPages > 3;
  return (
    <View style={{ gap: spacing.md, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1.2, borderColor: colors.border, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <Badge text={`صفحة ${formatNumber(page)} من ${formatNumber(totalPages)}`} tone="primary" icon="layers" />
        {totalCount !== undefined ? <Badge text={`${formatNumber(totalCount)} ${itemLabel}`} tone="info" /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        {jumps ? <Key accessibilityLabel="الصفحة الأولى" icon="chevron-double-right" enabled={canBack} onPress={() => onChange(1)} /> : null}
        <Key label="السابق" accessibilityLabel="السابق" icon="chevron-right" enabled={canBack} onPress={() => onChange(page - 1)} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.xs }}
        >
          {pageWindow(page, totalPages).map((slot, i) =>
            slot === 'gap' ? (
              <AppText key={`gap${i}`} variant="caption" weight="bold" color="textSubtle">
                •••
              </AppText>
            ) : (
              <Key
                key={slot}
                label={formatNumber(slot)}
                accessibilityLabel={`الصفحة ${formatNumber(slot)}`}
                current={slot === page}
                enabled={!disabled && slot !== page}
                onPress={() => onChange(slot)}
              />
            ),
          )}
        </ScrollView>
        <Key label="التالي" accessibilityLabel="التالي" icon="chevron-left" iconAfter enabled={canOn} onPress={() => onChange(page + 1)} />
        {jumps ? <Key accessibilityLabel="الصفحة الأخيرة" icon="chevron-double-left" enabled={canOn} onPress={() => onChange(totalPages)} /> : null}
      </View>
    </View>
  );
}

/** Pull-to-refresh in the theme's colours. */
export function ThemedRefreshControl(props: Omit<RefreshControlProps, 'colors' | 'tintColor'>) {
  const { colors } = useTheme();
  return <RefreshControl {...props} colors={[colors.primary]} tintColor={colors.primary} progressBackgroundColor={colors.surface} />;
}
