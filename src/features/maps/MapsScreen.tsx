// Maps (contract 9): the cars of the latest sort, only mine, or the uploaded map file, on a Google
// map (markers grouped by spot, my location, zoom, fit all) or as a list (search, on the map /
// without coordinates, nearest by road).
import Constants from 'expo-constants';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { Badge, Banner, Button, Card, Choices, EmptyState, ErrorState, FilterChips, Icon, InfoChips, LoadingState, PlateTag, SearchBox, SectionHeader, useToast } from '@/components/ui';
import { useMyGroup } from '@/features/auth/queries';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { CarsSheet } from './CarSheet';
import { MapButton } from './MapButton';
import { MapFileCard } from './MapFileCard';
import { useLatestMap, useUploadedMap } from './queries';
import { distancesFrom } from './routing';
import { canManageMapFile, filterCars, fitRegion, formatDistance, groupBySpot, mineOnly, onMap, toCars, type Distance, type MapCar } from './rules';

type Source = 'latest' | 'mine' | 'file';

/** Google on Android; on iOS when the build has the Google key (else Apple Maps, see app.config). */
const PROVIDER = Platform.OS === 'android' || Constants.expoConfig?.extra?.googleMapsOnIos ? PROVIDER_GOOGLE : undefined;
const RIYADH = { latitude: 24.7136, longitude: 46.6753, latitudeDelta: 0.3, longitudeDelta: 0.3 };

export function MapsScreen() {
  const { colors, radius, spacing } = useTheme();
  const user = useSession((s) => s.session?.user);
  const group = useMyGroup();
  const [source, setSource] = useState<Source>('latest');
  const [view, setView] = useState<'map' | 'list'>('map');
  const latest = useLatestMap(source !== 'file');
  const uploaded = useUploadedMap(source === 'file');
  const query = source === 'file' ? uploaded : latest;
  const canManage = group.isSuccess && canManageMapFile(user?.role, group.data !== null);

  let body;
  let summary: string | null = null;
  if (query.isPending) body = <LoadingState />;
  else if (query.isError) body = <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  else {
    const data = query.data;
    const all = data ? toCars(data.rows) : [];
    const cars = source === 'mine' ? mineOnly(all, user?.fullName ?? '') : all;
    summary = data
      ? `${formatNumber(cars.filter(onMap).length)} سيارة على الخريطة • ${formatNumber(cars.filter((c) => !onMap(c)).length)} بدون إحداثيات • ${formatDateTime(
          'preparedAt' in data ? data.preparedAt : data.uploadedAt,
        )}`
      : null;
    body = data ? (
      <CarsView key={source} cars={cars} view={view} />
    ) : (
      <EmptyState
        icon="map-marker-off-outline"
        title={source === 'file' ? 'لا يوجد ملف خريطة مرفوع' : 'لا توجد عملية فرز مكتملة بعد'}
        hint={source === 'file' ? 'يرفع المشرف ملف Excel فيه السيارات ومواقعها.' : 'تظهر هنا سيارات آخر فرز اكتمل.'}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{body}</View>
      {/* The first app's panel under the map: always in the same place, whatever is shown above it. */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{
          flexGrow: 0,
          maxHeight: '55%',
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderColor: colors.border,
          borderTopStartRadius: radius.xl,
          borderTopEndRadius: radius.xl,
        }}
        contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
      >
        {summary ? <SectionHeader plain title={summary} icon="car-multiple" tone="danger" /> : null}
        <Choices<Source>
          role="tab"
          options={[
            ['latest', 'الأحدث', 'clock-outline'],
            ['mine', 'سياراتي', 'account-outline'],
            ['file', 'الملف المرفوع', 'file-excel-outline'],
          ]}
          value={source}
          onChange={setSource}
        />
        <Choices
          role="tab"
          options={[
            ['map', 'الخريطة', 'map-outline'],
            ['list', 'القائمة', 'format-list-bulleted'],
          ]}
          value={view}
          onChange={setView}
        />
        {source === 'file' && canManage ? <MapFileCard file={uploaded.data ?? null} /> : null}
      </ScrollView>
    </View>
  );
}

function CarsView({ cars, view }: { cars: MapCar[]; view: 'map' | 'list' }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const getFix = useLocationGuard();
  const map = useRef<MapView>(null);
  const [listTab, setListTab] = useState<'onMap' | 'noCoords'>('onMap');
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<MapCar[] | null>(null);
  const [distances, setDistances] = useState<Map<string, Distance> | null>(null);
  const [sorting, setSorting] = useState(false);

  const spots = groupBySpot(cars);
  const region = fitRegion(spots) ?? RIYADH;
  const shown = filterCars(cars, search);
  const located = shown.filter(onMap);
  const unlocated = shown.filter((c) => !onMap(c));
  const listed = listTab === 'onMap' ? located : unlocated;
  const ordered = distances ? [...listed].sort((a, b) => (distances.get(a.key)?.km ?? Infinity) - (distances.get(b.key)?.km ?? Infinity)) : listed;

  const zoom = async (step: 1 | -1) => {
    const camera = await map.current?.getCamera();
    if (!camera) return;
    if (camera.zoom !== undefined) map.current?.animateCamera({ zoom: camera.zoom + step });
    else if (camera.altitude !== undefined) map.current?.animateCamera({ altitude: camera.altitude * (step > 0 ? 0.5 : 2) });
  };

  const showMe = async () => {
    const fix = await getFix();
    if (fix) map.current?.animateToRegion({ latitude: fix.latitude, longitude: fix.longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 });
  };

  const sortByRoad = async () => {
    setSorting(true);
    try {
      const fix = await getFix();
      if (!fix) return;
      const result = await distancesFrom(
        fix,
        located.map((c) => ({ key: c.key, latitude: c.latitude, longitude: c.longitude })),
      );
      setDistances(result);
      setListTab('onMap');
      if ([...result.values()].some((d) => !d.byRoad)) toast.show('تعذّر حساب بعض المسافات بالطريق، فعُرضت تقديرياً.', 'info');
    } finally {
      setSorting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {view === 'map' ? (
        <>
          <View style={{ flex: 1, minHeight: 200 }}>
            <MapView ref={map} provider={PROVIDER} style={{ flex: 1 }} initialRegion={region} showsUserLocation showsMyLocationButton={false}>
              {spots.map((spot) => (
                <Marker
                  key={spot.key}
                  coordinate={{ latitude: spot.latitude, longitude: spot.longitude }}
                  title={spot.cars.length > 1 ? `${spot.cars.length} سيارات` : formatPlate(spot.cars[0]!.plate)}
                  pinColor={spot.cars.length > 1 ? colors.warning : colors.danger}
                  accessibilityLabel={spot.cars.length > 1 ? `${spot.cars.length} سيارات في موقع واحد` : `سيارة ${formatPlate(spot.cars[0]!.plate)}`}
                  onPress={() => setOpened(spot.cars)}
                />
              ))}
            </MapView>
            <View style={{ position: 'absolute', top: spacing.md, start: spacing.md, gap: spacing.sm }}>
              <MapButton icon="crosshairs-gps" label="موقعي" onPress={() => void showMe()} />
              <MapButton icon="fit-to-page-outline" label="عرض الكل" disabled={!spots.length} onPress={() => map.current?.animateToRegion(region)} />
              <MapButton icon="plus" label="تكبير" onPress={() => void zoom(1)} />
              <MapButton icon="minus" label="تصغير" onPress={() => void zoom(-1)} />
            </View>
          </View>
          {!spots.length ? (
            <View style={{ position: 'absolute', bottom: spacing.md, start: spacing.md, end: spacing.md }}>
              <Banner tone="info" message="لا توجد سيارات بإحداثيات لعرضها على الخريطة." />
            </View>
          ) : null}
        </>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
          <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الشارع أو الحي" />
          <FilterChips
            options={[
              { value: 'onMap', label: 'على الخريطة', count: located.length, icon: 'map-marker-outline' },
              { value: 'noCoords', label: 'بدون إحداثيات', count: unlocated.length, icon: 'map-marker-off-outline' },
            ]}
            value={listTab}
            onChange={setListTab}
          />
          {listTab === 'onMap' ? (
            <Button label="ترتيب حسب الأقرب بالطريق" icon="navigation-variant-outline" variant="secondary" loading={sorting} disabled={!located.length} onPress={() => void sortByRoad()} />
          ) : null}
          {ordered.length ? (
            ordered.map((car) => {
              const distance = distances?.get(car.key);
              return (
                <Pressable key={car.key} accessibilityRole="button" accessibilityLabel={`تفاصيل ${formatPlate(car.plate)}`} onPress={() => setOpened([car])}>
                  <Card>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                      <PlateTag plate={formatPlate(car.plate)} />
                      {distance ? <Badge text={formatDistance(distance)} tone="teal" icon="navigation-variant" /> : <Icon name="chevron-left" color="textSubtle" />}
                    </View>
                    <InfoChips
                      items={[
                        { icon: 'map-marker-outline', text: [car.district, car.street].filter(Boolean).join(' - '), tone: 'teal' },
                        { icon: 'car-outline', text: car.vehicleType, tone: 'info' },
                      ]}
                    />
                  </Card>
                </Pressable>
              );
            })
          ) : (
            <EmptyState title="لا توجد سيارات" hint={search ? 'غيّر كلمة البحث.' : 'لا شيء في هذه القائمة.'} />
          )}
        </ScrollView>
      )}
      <CarsSheet cars={opened} onClose={() => setOpened(null)} />
    </View>
  );
}
