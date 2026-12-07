import { RefreshControl, View, type RefreshControlProps } from 'react-native';

import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { Badge } from './Badge';
import { Button } from './Button';

export type PaginationBarProps = {
  /** 1-based, as the backend's paged lists. */
  page: number;
  totalPages: number;
  totalCount?: number;
  onChange: (page: number) => void;
  disabled?: boolean;
};

/** "Page 2 of 5" with previous / next; hidden when everything fits on one page. */
export function PaginationBar({ page, totalPages, totalCount, onChange, disabled = false }: PaginationBarProps) {
  const { colors, radius, spacing } = useTheme();
  if (totalPages <= 1) return null;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <Badge text={`الصفحة ${formatNumber(page)} من ${formatNumber(totalPages)}`} tone="primary" icon="layers" />
        {totalCount !== undefined ? <Badge text={`${formatNumber(totalCount)} عنصر`} /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Button label="السابقة" size="sm" variant="secondary" icon="chevron-right" disabled={disabled || page <= 1} onPress={() => onChange(page - 1)} style={{ flex: 1 }} />
        <Button label="التالية" size="sm" variant="secondary" icon="chevron-left" disabled={disabled || page >= totalPages} onPress={() => onChange(page + 1)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** Pull-to-refresh in the theme's colours. */
export function ThemedRefreshControl(props: Omit<RefreshControlProps, 'colors' | 'tintColor'>) {
  const { colors } = useTheme();
  return <RefreshControl {...props} colors={[colors.primary]} tintColor={colors.primary} progressBackgroundColor={colors.surface} />;
}
