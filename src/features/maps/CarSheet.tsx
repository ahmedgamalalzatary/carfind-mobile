// A car on the map (contract 9): everything known about it, copy the plate or the coordinates, open
// it in Google Maps or start navigation.
import * as Clipboard from 'expo-clipboard';
import { Linking, View } from 'react-native';

import { ActionBar, AppText, Button, Card, DetailsBox, Field, Icon, IconButton, PlateTag, Sheet, useToast } from '@/components/ui';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { googleMapsLink, navigationLink, onMap, type MapCar } from './rules';

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return <Field label={label} value={value?.trim()} />;
}

export function CarDetails({ car }: { car: MapCar }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const plate = formatPlate(car.plate);
  const copy = async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    toast.show(done, 'success');
  };

  return (
    <Card accessibilityLabel={`سيارة ${plate}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <PlateTag plate={plate} tone="danger" size="lg" />
        <IconButton icon="content-copy" label="نسخ اللوحة" tone="primary" onPress={() => void copy(plate, 'تم نسخ اللوحة.')} />
      </View>
      {car.source?.trim() ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.sm,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: `${colors.warning}55`,
            backgroundColor: colors.warningSoft,
          }}
        >
          <Icon name="file-outline" color="warning" size={18} />
          <AppText variant="label" weight="semibold" color="warning">
            المصدر
          </AppText>
          <AppText variant="label" weight="bold" style={{ flex: 1 }}>
            {car.source}
          </AppText>
        </View>
      ) : null}
      <DetailsBox>
        {car.extra.map(([label, value]) => (
          <Line key={label} label={label} value={value} />
        ))}
        <Line label="نوع السيارة" value={car.vehicleType} />
        <Line label="الحي" value={car.district} />
        <Line label="الشارع" value={car.street} />
        <Line label="المسجل" value={car.recorderName} />
        <Line label="وقت التسجيل" value={car.recordedAt} />
        <Line label="ملاحظات" value={car.notes} />
      </DetailsBox>
      {onMap(car) ? (
        <>
          <Button label="الملاحة" icon="navigation-variant" onPress={() => void Linking.openURL(navigationLink(car))} fullWidth />
          <ActionBar
            actions={[
              { label: 'خرائط Google', accessibilityLabel: 'فتح في خرائط Google', icon: 'google-maps', tone: 'teal', onPress: () => void Linking.openURL(googleMapsLink(car)) },
              { label: 'نسخ الإحداثيات', icon: 'map-marker-outline', tone: 'info', onPress: () => void copy(`${car.latitude}, ${car.longitude}`, 'تم نسخ الإحداثيات.') },
            ]}
          />
        </>
      ) : car.locationLink ? (
        <Button label="فتح الموقع" icon="map-marker-outline" onPress={() => void Linking.openURL(car.locationLink!)} fullWidth />
      ) : null}
    </Card>
  );
}

/** The cars of one marker (several when they share a spot). */
export function CarsSheet({ cars, onClose }: { cars: MapCar[] | null; onClose: () => void }) {
  const { spacing } = useTheme();
  if (!cars?.length) return null;
  return (
    <Sheet visible title={cars.length > 1 ? `${cars.length} سيارات في هذا الموقع` : formatPlate(cars[0]!.plate)} icon="car-outline" iconTone="danger" onClose={onClose}>
      <View style={{ gap: spacing.sm }}>
        {cars.map((car) => (
          <CarDetails key={car.key} car={car} />
        ))}
      </View>
    </Sheet>
  );
}
