import * as Clipboard from 'expo-clipboard';
import { Linking, View } from 'react-native';

import { AppText, Badge, Button, Card, PlateTag, useToast } from '@/components/ui';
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
    <Card tone={row.isMatched ? 'danger' : 'default'} accessibilityLabel={`لوحة ${plate}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <PlateTag plate={plate} tone={row.isMatched ? 'danger' : 'default'} />
        <Badge
          text={row.isMatched ? 'مطلوبة' : 'سليمة'}
          tone={row.isMatched ? 'danger' : 'success'}
          icon={row.isMatched ? 'alert-octagon' : 'shield-check'}
        />
      </View>
      {row.vehicleType ? <AppText weight="semibold">{row.vehicleType}</AppText> : null}
      {place ? <AppText color="textMuted">{place}</AppText> : null}
      {row.recorderName ? <AppText color="textMuted">{`المسجل: ${row.recorderName}`}</AppText> : null}
      <AppText variant="caption" color="textMuted">
        {formatDateTime(row.checkedAt)}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label="نسخ اللوحة" size="sm" variant="ghost" icon="content-copy" onPress={() => void copy(plate, 'تم نسخ اللوحة.')} />
        {row.locationLink ? (
          <>
            <Button label="الموقع" size="sm" variant="ghost" icon="map-marker-outline" onPress={() => void Linking.openURL(row.locationLink!)} />
            <Button label="نسخ الموقع" size="sm" variant="ghost" icon="link-variant" onPress={() => void copy(row.locationLink!, 'تم نسخ رابط الموقع.')} />
          </>
        ) : null}
        <Button label="تعديل" size="sm" variant="secondary" icon="pencil-outline" disabled={locked} onPress={onEdit} />
        <Button label="حذف" size="sm" variant="danger" icon="trash-can-outline" disabled={locked} onPress={onDelete} />
      </View>
    </Card>
  );
}
