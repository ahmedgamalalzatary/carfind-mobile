// A car on the map (contract 9): everything known about it, copy the plate or the coordinates, open
// it in Google Maps or start navigation.
import * as Clipboard from 'expo-clipboard';
import { Linking, View } from 'react-native';

import { AppText, Button, Card, Sheet, useToast } from '@/components/ui';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { googleMapsLink, navigationLink, onMap, type MapCar } from './rules';

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value?.trim()) return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      <AppText color="textMuted">{label}</AppText>
      <AppText style={{ flexShrink: 1 }}>{value}</AppText>
    </View>
  );
}

export function CarDetails({ car }: { car: MapCar }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const plate = formatPlate(car.plate);
  const copy = async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    toast.show(done, 'success');
  };

  return (
    <Card accessibilityLabel={`سيارة ${plate}`}>
      <AppText variant="title" weight="bold">
        {plate}
      </AppText>
      <View style={{ gap: spacing.xs }}>
        {car.extra.map(([label, value]) => (
          <Line key={label} label={label} value={value} />
        ))}
        <Line label="نوع السيارة" value={car.vehicleType} />
        <Line label="الحي" value={car.district} />
        <Line label="الشارع" value={car.street} />
        <Line label="المسجل" value={car.recorderName} />
        <Line label="وقت التسجيل" value={car.recordedAt} />
        <Line label="ملاحظات" value={car.notes} />
        <Line label="المصدر" value={car.source} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label="نسخ اللوحة" size="sm" variant="ghost" onPress={() => void copy(plate, 'تم نسخ اللوحة.')} />
        {onMap(car) ? (
          <>
            <Button
              label="نسخ الإحداثيات"
              size="sm"
              variant="ghost"
              onPress={() => void copy(`${car.latitude}, ${car.longitude}`, 'تم نسخ الإحداثيات.')}
            />
            <Button label="فتح في خرائط Google" size="sm" variant="secondary" onPress={() => void Linking.openURL(googleMapsLink(car))} />
            <Button label="الملاحة" size="sm" onPress={() => void Linking.openURL(navigationLink(car))} />
          </>
        ) : car.locationLink ? (
          <Button label="فتح الموقع" size="sm" variant="secondary" onPress={() => void Linking.openURL(car.locationLink!)} />
        ) : null}
      </View>
    </Card>
  );
}

/** The cars of one marker (several when they share a spot). */
export function CarsSheet({ cars, onClose }: { cars: MapCar[] | null; onClose: () => void }) {
  const { spacing } = useTheme();
  if (!cars?.length) return null;
  return (
    <Sheet visible title={cars.length > 1 ? `${cars.length} سيارات في هذا الموقع` : formatPlate(cars[0]!.plate)} onClose={onClose}>
      <View style={{ gap: spacing.sm }}>
        {cars.map((car) => (
          <CarDetails key={car.key} car={car} />
        ))}
      </View>
    </Sheet>
  );
}
