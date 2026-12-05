// Maps (contract 9): the cars of the latest sort, only mine, or the uploaded map file, on a Google
// map (markers grouped by spot, my location, zoom, fit all) or as a list (search, on the map /
// without coordinates, nearest by road).
import Constants from 'expo-constants';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { AppText, Banner, Button, Card, EmptyState, ErrorState, LoadingState, SearchBox, useToast } from '@/components/ui';
import { useMyGroup } from '@/features/auth/queries';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { CarsSheet } from './CarSheet';
import { MapFileCard } from './MapFileCard';
import { useLatestMap, useUploadedMap } from './queries';
import { distancesFrom } from './routing';
import { canManageMapFile, filterCars, fitRegion, formatDistance, groupBySpot, mineOnly, onMap, toCars, type Distance, type MapCar } from './rules';

type Source = 'latest' | 'mine' | 'file';

/** Google on Android; on iOS when the build has the Google key (else Apple Maps, see app.config). */
const PROVIDER = Platform.OS === 'android' || Constants.expoConfig?.extra?.googleMapsOnIos ? PROVIDER_GOOGLE : undefined;
const RIYADH = { latitude: 24.7136, longitude: 46.6753, latitudeDelta: 0.3, longitudeDelta: 0.3 };

function Tabs<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm }}>
      {options.map(([v, label]) => (
        <Pressable
          key={v}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === v }}
          accessibilityLabel={label}
          onPress={() => onChange(v)}
          style={{
            flex: 1,
            alignItems: 'center',
            paddingVertical: spacing.sm,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: value === v ? colors.primary : colors.border,
            backgroundColor: value === v ? colors.primarySoft : colors.surface,
          }}
        >
          <AppText variant="label" weight="bold" color={value === v ? 'primary' : 'textMuted'}>
            {label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

export function MapsScreen() {
  const { spacing } = useTheme();
  const user = useSession((s) => s.session?.user);
  const group = useMyGroup();
  const [source, setSource] = useState<Source>('latest');
  const latest = useLatestMap(source !== 'file');
  const uploaded = useUploadedMap(source === 'file');
  const query = source === 'file' ? uploaded : latest;
  const canManage = group.isSuccess && canManageMapFile(user?.role, group.data !== null);

  let body;
  if (query.isPending) body = <LoadingState />;
  else if (query.isError) body = <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  else {
    const data = query.data;
    const all = data ? toCars(data.rows) : [];
    const cars = source === 'mine' ? mineOnly(all, user?.fullName ?? '') : all;
    const summary = data
      ? `${formatNumber(cars.filter(onMap).length)} سيارة على الخريطة • ${formatNumber(cars.filter((c) => !onMap(c)).length)} بدون إحداثيات • ${formatDateTime(
          'preparedAt' in data ? data.preparedAt : data.uploadedAt,
        )}`
      : null;
    body = data ? (
      <>
        {summary ? <AppText color="textMuted">{summary}</AppText> : null}
        <CarsView key={source} cars={cars} />
      </>
    ) : (
      <EmptyState
        title={source === 'file' ? 'لا يوجد ملف خريطة مرفوع' : 'لا توجد عملية فرز مكتملة بعد'}
        hint={source === 'file' ? 'يرفع المشرف ملف Excel فيه السيارات ومواقعها.' : 'تظهر هنا سيارات آخر فرز اكتمل.'}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
      <Tabs
        options={[
          ['latest', 'الأحدث'],
          ['mine', 'سياراتي'],
          ['file', 'الملف المرفوع'],
        ]}
        value={source}
        onChange={setSource}
      />
      {source === 'file' && canManage ? <MapFileCard file={uploaded.data ?? null} /> : null}
      {body}
    </ScrollView>
  );
}

function CarsView({ cars }: { cars: MapCar[] }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const getFix = useLocationGuard();
  const map = useRef<MapView>(null);
  const [view, setView] = useState<'map' | 'list'>('map');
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
    <View style={{ gap: spacing.md }}>
      <Tabs
        options={[
          ['map', 'الخريطة'],
          ['list', 'القائمة'],
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'map' ? (
        <View style={{ gap: spacing.sm }}>
          {!spots.length ? <Banner tone="info" message="لا توجد سيارات بإحداثيات لعرضها على الخريطة." /> : null}
          <View style={{ height: 420, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
            <MapView ref={map} provider={PROVIDER} style={{ flex: 1 }} initialRegion={region} showsUserLocation showsMyLocationButton={false}>
              {spots.map((spot) => (
                <Marker
                  key={spot.key}
                  coordinate={{ latitude: spot.latitude, longitude: spot.longitude }}
                  title={spot.cars.length > 1 ? `${spot.cars.length} سيارات` : formatPlate(spot.cars[0]!.plate)}
                  pinColor={spot.cars.length > 1 ? colors.warning : colors.primary}
                  accessibilityLabel={spot.cars.length > 1 ? `${spot.cars.length} سيارات في موقع واحد` : `سيارة ${formatPlate(spot.cars[0]!.plate)}`}
                  onPress={() => setOpened(spot.cars)}
                />
              ))}
            </MapView>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Button label="عرض الكل" size="sm" variant="secondary" disabled={!spots.length} onPress={() => map.current?.animateToRegion(region)} />
            <Button label="موقعي" size="sm" variant="secondary" onPress={() => void showMe()} />
            <Button label="تكبير" size="sm" variant="ghost" onPress={() => void zoom(1)} />
            <Button label="تصغير" size="sm" variant="ghost" onPress={() => void zoom(-1)} />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الشارع أو الحي" />
          <Tabs
            options={[
              ['onMap', `على الخريطة (${formatNumber(located.length)})`],
              ['noCoords', `بدون إحداثيات (${formatNumber(unlocated.length)})`],
            ]}
            value={listTab}
            onChange={setListTab}
          />
          {listTab === 'onMap' ? (
            <Button label="ترتيب حسب الأقرب بالطريق" size="sm" variant="secondary" loading={sorting} disabled={!located.length} onPress={() => void sortByRoad()} />
          ) : null}
          {ordered.length ? (
            ordered.map((car) => {
              const distance = distances?.get(car.key);
              return (
                <Pressable key={car.key} accessibilityRole="button" accessibilityLabel={`تفاصيل ${formatPlate(car.plate)}`} onPress={() => setOpened([car])}>
                  <Card>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                      <AppText weight="bold">{formatPlate(car.plate)}</AppText>
                      {distance ? <AppText color="primary">{formatDistance(distance)}</AppText> : null}
                    </View>
                    {[car.district, car.street].filter(Boolean).length ? (
                      <AppText color="textMuted">{[car.district, car.street].filter(Boolean).join(' - ')}</AppText>
                    ) : null}
                    {car.vehicleType ? <AppText color="textMuted">{car.vehicleType}</AppText> : null}
                  </Card>
                </Pressable>
              );
            })
          ) : (
            <EmptyState title="لا توجد سيارات" hint={search ? 'غيّر كلمة البحث.' : 'لا شيء في هذه القائمة.'} />
          )}
        </View>
      )}
      <CarsSheet cars={opened} onClose={() => setOpened(null)} />
    </View>
  );
}
