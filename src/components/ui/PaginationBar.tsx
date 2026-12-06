import { RefreshControl, View, type RefreshControlProps } from 'react-native';

import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

export type PaginationBarProps = {
  /** 1-based, as the backend's paged lists. */
  page: number;
  totalPages: number;
  totalCount?: number;
  onChange: (page: number) => void;
  disabled?: boolean;
};

/** Previous / next with "page 2 of 5"; hidden when everything fits on one page. */
export function PaginationBar({ page, totalPages, totalCount, onChange, disabled = false }: PaginationBarProps) {
  const { spacing } = useTheme();
  if (totalPages <= 1) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
      <Button label="السابقة" size="sm" variant="secondary" icon="chevron-right" disabled={disabled || page <= 1} onPress={() => onChange(page - 1)} />
      <View style={{ alignItems: 'center' }}>
        <AppText variant="label" weight="semibold">{`الصفحة ${formatNumber(page)} من ${formatNumber(totalPages)}`}</AppText>
        {totalCount !== undefined ? (
          <AppText variant="caption" color="textMuted">{`${formatNumber(totalCount)} عنصر`}</AppText>
        ) : null}
      </View>
      <Button
        label="التالية"
        size="sm"
        variant="secondary"
        icon="chevron-left"
        disabled={disabled || page >= totalPages}
        onPress={() => onChange(page + 1)}
      />
    </View>
  );
}

/** Pull-to-refresh in the theme's colours. */
export function ThemedRefreshControl(props: Omit<RefreshControlProps, 'colors' | 'tintColor'>) {
  const { colors } = useTheme();
  return <RefreshControl {...props} colors={[colors.primary]} tintColor={colors.primary} progressBackgroundColor={colors.surface} />;
}
