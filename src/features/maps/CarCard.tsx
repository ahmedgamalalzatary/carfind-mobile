// The card of a tapped marker (contract 9), over the foot of the map as in the first app: everything known about
// the car, or about each car when several share the spot. Tap the plate or the coordinates to copy them.
import * as Clipboard from 'expo-clipboard';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Button, DetailsBox, Divider, Field, Icon, IconButton, useToast } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { formatDistance, navigationLink, onMap, recordedText, type Distance, type MapCar } from './rules';

/** Opens the way to a car, or the link its file gave; false when it has neither. */
export function openWay(car: MapCar): boolean {
  const link = onMap(car) ? navigationLink(car) : car.locationLink;
  if (!link) return false;
  void Linking.openURL(link).catch(() => undefined);
  return true;
}

function useCopy() {
  const toast = useToast();
  return (text: string, done: string) => {
    tick.selection();
    void Clipboard.setStringAsync(text).then(() => toast.show(done, 'success'));
  };
}

function PlateLine({ car }: { car: MapCar }) {
  const { spacing } = useTheme();
  const copy = useCopy();
  const plate = formatPlate(car.plate);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`نسخ اللوحة ${plate}`}
      onPress={() => copy(plate, 'تم نسخ اللوحة.')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name="car" size={20} color="danger" />
      <AppText variant="title" weight="heavy" color="danger" style={{ letterSpacing: 1 }}>
        {plate}
      </AppText>
      <Icon name="content-copy" size={15} color="textSubtle" />
    </Pressable>
  );
}

function CoordinatesLine({ car }: { car: MapCar }) {
  const { spacing } = useTheme();
  const copy = useCopy();
  if (!onMap(car)) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Icon name="map-marker-off" size={15} color="warning" />
        <AppText variant="caption" weight="semibold" color="warning">
          لا يوجد موقع لهذه السيارة في السجل
        </AppText>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="نسخ الإحداثيات"
      hitSlop={spacing.sm}
      onPress={() => copy(`${car.latitude}, ${car.longitude}`, 'تم نسخ الإحداثيات.')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name="map-marker-outline" size={15} color="textMuted" />
      <AppText variant="caption" color="textMuted" style={{ writingDirection: 'ltr' }}>
        {`${car.latitude.toFixed(5)}, ${car.longitude.toFixed(5)}`}
      </AppText>
      <Icon name="content-copy" size={12} color="textSubtle" />
    </Pressable>
  );
}

function CarBody({ car, distance }: { car: MapCar; distance: Distance | undefined }) {
  const { colors, radius, spacing } = useTheme();
  const lines: [string, string | null][] = [
    ['الشارع', car.street],
    ['الحي', car.district],
    ['نوع المركبة', car.vehicleType],
    ...car.extra,
    ['اسم المسجل', car.recorderName],
    ['تاريخ التسجيل', recordedText(car.recordedAt)],
    ['ملاحظات', car.notes],
  ];
  const filled = lines.filter((l): l is [string, string] => Boolean(l[1]?.trim()));
  return (
    <>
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
            مصدر السجل:
          </AppText>
          <AppText variant="label" weight="bold" style={{ flex: 1 }}>
            {car.source}
          </AppText>
        </View>
      ) : null}
      {distance ? (
        <View style={{ flexDirection: 'row' }}>
          <Badge text={`من موقعك: ${formatDistance(distance)}`} tone="teal" icon="navigation-variant" />
        </View>
      ) : null}
      {filled.length ? (
        <DetailsBox>
          {filled.map(([label, value]) => (
            <Field key={label} label={label} value={value.trim()} />
          ))}
        </DetailsBox>
      ) : null}
      {onMap(car) || car.locationLink ? <Button label="فتح في خرائط Google" icon="navigation-variant" variant="teal" onPress={() => openWay(car)} fullWidth /> : null}
    </>
  );
}

export function CarCard({ cars, distance, onClose }: { cars: MapCar[]; distance: Distance | undefined; onClose: () => void }) {
  const { colors, radius, spacing, shadows } = useTheme();
  const [first] = cars;
  if (!first) return null;
  const several = cars.length > 1;
  return (
    <View
      accessibilityLabel={several ? `${cars.length} لوحات في هذا الموقع` : `سيارة ${formatPlate(first.plate)}`}
      style={{
        maxHeight: '100%',
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.border,
        borderTopWidth: 4,
        borderTopColor: several ? colors.teal : colors.primary,
        backgroundColor: colors.surface,
        boxShadow: shadows.float,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          {several ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="layers" color="teal" />
              <AppText weight="bold" accessibilityRole="header">{`${cars.length} لوحات في هذا الموقع`}</AppText>
            </View>
          ) : (
            <PlateLine car={first} />
          )}
          <CoordinatesLine car={first} />
        </View>
        <IconButton icon="close" label="إغلاق البطاقة" onPress={onClose} />
      </View>
      <Divider />
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }}>
        {several
          ? cars.map((car, i) => (
              <View key={car.key} style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <PlateLine car={car} />
                  <Badge text={`#${i + 1}`} />
                </View>
                {/* One spot, one distance: said once. */}
                <CarBody car={car} distance={i ? undefined : distance} />
              </View>
            ))
          : <CarBody car={first} distance={distance} />}
      </ScrollView>
    </View>
  );
}
