import * as Clipboard from 'expo-clipboard';
import { Linking, View } from 'react-native';

import { ActionBar, Badge, Card, InfoChips, PlateTag, useToast } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import type { CheckRow } from './rules';

/** One checked plate in the history, with copy, map, edit and delete. */
export function PlateRowCard({
  row,
  locked,
  onEdit,
  onDelete,
}: {
  row: CheckRow;
  /** The session still records: the server refuses edits and deletes. */
  locked: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { spacing } = useTheme();
  const toast = useToast();
  const plate = formatPlate(row.normalizedPlate);
  const place = [row.district, row.street].filter(Boolean).join(' - ');

  const copy = async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    toast.show(done, 'success');
  };

  return (
    <Card tone={row.isMatched ? 'success' : 'default'} accessibilityLabel={`لوحة ${plate}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <PlateTag plate={plate} tone={row.isMatched ? 'success' : 'default'} />
        <Badge
          text={row.isMatched ? 'مطلوبة' : 'سليمة'}
          tone={row.isMatched ? 'primary' : 'default'}
          icon={row.isMatched ? 'check-decagram' : 'check-circle-outline'}
        />
      </View>
      <InfoChips
        items={[
          { icon: 'car-outline', text: row.vehicleType, tone: 'info' },
          { icon: 'map-marker-outline', text: place, tone: 'teal' },
          { icon: 'account-outline', text: row.recorderName },
          { icon: 'clock-outline', text: formatDateTime(row.checkedAt), tone: 'neutral' },
        ]}
      />
      <ActionBar
        actions={[
          { label: 'نسخ اللوحة', icon: 'content-copy', onPress: () => void copy(plate, 'تم نسخ اللوحة.') },
          row.locationLink ? { label: 'الموقع', icon: 'map-marker-outline', tone: 'teal', onPress: () => void Linking.openURL(row.locationLink!) } : null,
          row.locationLink ? { label: 'نسخ الموقع', icon: 'link-variant', tone: 'info', onPress: () => void copy(row.locationLink!, 'تم نسخ رابط الموقع.') } : null,
          { label: 'تعديل', icon: 'playlist-edit', tone: 'teal', disabled: locked, onPress: onEdit },
          { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', disabled: locked, onPress: onDelete },
        ]}
      />
    </Card>
  );
}
