// The cars of the map as a list (contract 9), the first app's sheet: search, on the map or without coordinates,
// and nearest first by road. A car opens its card on the map.
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { AppText, Badge, Button, EmptyState, FilterChips, Icon, SearchBox, Sheet } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { openWay } from './CarCard';
import { filterCars, formatDistance, onMap, recordedText, spotKey, type Distance, type MapCar } from './rules';

export type CarsTab = 'onMap' | 'noCoords';

type Props = {
  title: string;
  cars: MapCar[];
  startTab: CarsTab;
  /** By spot, from the user's place; with `nearest` the list follows them. */
  distances: Map<string, Distance> | null;
  nearest: boolean;
  /** Finds the user and measures the way to every car. */
  onNearest: () => void;
  onAll: () => void;
  onPick: (car: MapCar) => void;
  onClose: () => void;
};

export function CarsListSheet({ title, cars, startTab, distances, nearest, onNearest, onAll, onPick, onClose }: Props) {
  const { colors, radius, spacing } = useTheme();
  const [tab, setTab] = useState<CarsTab>(startTab);
  const [search, setSearch] = useState('');

  const shown = filterCars(cars, search);
  const located = shown.filter(onMap);
  const unlocated = shown.filter((c) => !onMap(c));
  const distanceOf = (car: MapCar) => (onMap(car) ? distances?.get(spotKey(car)) : undefined);
  const byDistance = nearest && tab === 'onMap';
  const listed: MapCar[] = tab === 'noCoords' ? unlocated : byDistance ? [...located].sort((a, b) => (distanceOf(a)?.km ?? Infinity) - (distanceOf(b)?.km ?? Infinity)) : located;

  return (
    <Sheet visible scroll={false} title={title} subtitle={`${formatNumber(cars.filter(onMap).length)} سيارة على الخريطة`} icon={nearest ? 'navigation-variant' : 'car-multiple'} iconTone="teal" onClose={onClose}>
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الشارع أو الحي" />
      <FilterChips<CarsTab>
        options={[
          { value: 'onMap', label: 'على الخريطة', count: located.length, icon: 'map-marker' },
          { value: 'noCoords', label: 'بدون إحداثيات', count: unlocated.length, icon: 'map-marker-off' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'onMap' && located.length ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.sm,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: nearest ? `${colors.teal}59` : colors.border,
            backgroundColor: nearest ? colors.tealSoft : colors.surfaceRaised,
          }}
        >
          <Icon name={nearest ? 'crosshairs-gps' : 'crosshairs'} color={nearest ? 'teal' : 'textMuted'} />
          <AppText variant="caption" weight="semibold" style={{ flex: 1 }}>
            {nearest ? 'مرتبة بالأقرب إليك في طريق القيادة (OSRM)' : 'حدد موقعك لحساب مسافة القيادة لكل سيارة'}
          </AppText>
          <Button
            label={nearest ? 'إلغاء الترتيب' : 'الترتيب بالأقرب'}
            icon="sort"
            size="sm"
            variant="secondary"
            onPress={() => {
              tick.selection();
              if (nearest) onAll();
              else onNearest();
            }}
          />
        </View>
      ) : null}
      <FlatList
        data={listed}
        keyExtractor={(c) => c.key}
        renderItem={({ item }) => <CarRow car={item} distance={distanceOf(item)} onPress={() => onPick(item)} />}
        initialNumToRender={8}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.sm }}
        ListEmptyComponent={<EmptyState icon="magnify-close" title="لا توجد سيارات" hint={search ? 'غيّر كلمة البحث.' : 'لا شيء في هذه القائمة.'} />}
      />
    </Sheet>
  );
}

function CarRow({ car, distance, onPress }: { car: MapCar; distance: Distance | undefined; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const place = [car.district, car.street].filter((v) => v?.trim()).join(' • ');
  const record = [car.recorderName, recordedText(car.recordedAt)].filter((v) => v?.trim()).join(' | ');
  const located = onMap(car);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`تفاصيل ${formatPlate(car.plate)}`}
        onPress={() => {
          tick.selection();
          onPress();
        }}
        style={({ pressed }) => ({ flex: 1, gap: spacing.xxs, padding: spacing.md, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
          <AppText weight="heavy" color="danger" style={{ letterSpacing: 1 }}>
            {formatPlate(car.plate)}
          </AppText>
          {car.vehicleType?.trim() ? <Badge text={car.vehicleType} tone="teal" /> : null}
        </View>
        <AppText variant="label" numberOfLines={2}>
          {place || 'المكان غير مسجل'}
        </AppText>
        {record ? (
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {record}
          </AppText>
        ) : null}
        {car.source?.trim() ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon name="folder-outline" size={14} color="warning" />
            <AppText variant="caption" color="warning" numberOfLines={1} style={{ flexShrink: 1 }}>
              {car.source}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      <View style={{ alignItems: 'center', gap: spacing.xs, paddingEnd: spacing.md }}>
        {distance ? <Badge text={formatDistance(distance)} tone="teal" /> : located ? <Badge text="على الخريطة" tone="primary" /> : <Badge text="بلا موقع" tone="warning" />}
        {located || car.locationLink ? (
          <Button label="ملاحة" accessibilityLabel={`ملاحة إلى ${formatPlate(car.plate)}`} icon="navigation-variant" size="sm" variant="ghost" onPress={() => openWay(car)} />
        ) : null}
      </View>
    </View>
  );
}
