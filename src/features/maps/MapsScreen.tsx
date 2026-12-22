// Maps (contract 9), laid out as in the first app: the map fills the page, with the cars of the latest sort or of
// the uploaded map file; a tapped marker opens its card over the map; the panel at the foot switches the source,
// shows everything, refreshes, manages the file, and opens the list or the nearest cars.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { afterPopup, AppText, Button, Choices, Chip, Icon, IconButton, useConfirm, useToast, type IconName } from '@/components/ui';
import { useMyGroup } from '@/features/auth/queries';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useBackCloses } from '@/lib/useBackCloses';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { deleteMapFile } from './api';
import { CarCard } from './CarCard';
import { CarsListSheet, type CarsTab } from './CarsListSheet';
import { MapButtons } from './MapButton';
import { MapCanvas, MapPin, type MapCanvasRef } from './MapCanvas';
import { MapFileSheet } from './MapFileSheet';
import { mapKeys, useLatestMap, useUploadedMap } from './queries';
import { distancesFrom } from './routing';
import { canManageMapFile, fitBounds, groupBySpot, mineOnly, onMap, spotKey, toCars, type Distance, type MapCar } from './rules';

type Source = 'latest' | 'file';

export function MapsScreen() {
  const { colors, radius, spacing, shadows } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const getFix = useLocationGuard();
  const user = useSession((s) => s.session?.user);
  const group = useMyGroup();
  const map = useRef<MapCanvasRef>(null);
  const [source, setSource] = useState<Source>('latest');
  const [mine, setMine] = useState(false);
  const [selected, setSelected] = useState<MapCar[] | null>(null);
  useBackCloses(selected !== null, useCallback(() => setSelected(null), []));
  const [list, setList] = useState<{ nearest: boolean; tab: CarsTab } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [distances, setDistances] = useState<Map<string, Distance> | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [skippedSeen, setSkippedSeen] = useState(false);
  const latest = useLatestMap();
  const uploaded = useUploadedMap();

  const file = uploaded.data ?? null;
  const query = source === 'file' ? uploaded : latest;
  const canManage = group.isSuccess && canManageMapFile(user?.role, group.data !== null);
  const onlyMine = source === 'latest' && mine;
  const rows = query.data?.rows;
  const myName = user?.fullName ?? '';
  const cars = useMemo(() => {
    const all = toCars(rows ?? []);
    return onlyMine ? mineOnly(all, myName) : all;
  }, [rows, onlyMine, myName]);
  const spots = useMemo(() => groupBySpot(cars), [cars]);
  const bounds = useMemo(() => fitBounds(spots), [spots]);
  const located = cars.filter(onMap).length;
  const skipped = cars.filter((c) => !onMap(c));
  const sourceName = source === 'file' ? (file?.fileName ?? 'ملف الخريطة') : 'أحدث فرز';
  const selectedKey = selected?.[0] && onMap(selected[0]) ? spotKey(selected[0]) : null;
  // New data gets a map that opens on its cars; a refresh of the same data leaves the view alone.
  const shownData = `${source}-${latest.data && source === 'latest' ? latest.data.preparedAt : source === 'file' && file ? file.uploadedAt : 'none'}`;

  const change = (next: Source) => {
    setSource(next);
    setSelected(null);
    setDistances(null);
    setSkippedSeen(false);
  };

  const showMe = async () => {
    const fix = await getFix();
    if (fix) map.current?.showMe(fix);
  };

  const showAll = () => {
    setSelected(null);
    if (bounds) map.current?.fit(bounds);
  };

  const refresh = async () => {
    const { error } = await query.refetch();
    if (error) toast.show(error.message, 'error');
    else toast.show('تم تحديث الخريطة.', 'success');
  };

  const openNearest = async () => {
    setMeasuring(true);
    try {
      const fix = await getFix();
      if (!fix) return;
      const found = await distancesFrom(fix, spots);
      setDistances(found.distances);
      if (found.failed) toast.show('تعذّر حساب المسافات بالطريق، فعُرضت تقديرياً.', 'info');
      afterPopup(() => setList({ nearest: true, tab: 'onMap' }));
    } finally {
      setMeasuring(false);
    }
  };

  const removeFile = async () => {
    const yes = await confirm({ title: 'حذف ملف الخريطة', itemName: file?.fileName, message: 'تختفي سياراته من الخريطة. لا يمكن التراجع.', destructive: true });
    if (!yes) return;
    try {
      await deleteMapFile(api());
      toast.show('تم حذف ملف الخريطة.', 'success');
      setSelected(null);
      await queryClient.invalidateQueries({ queryKey: mapKeys.uploaded });
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const pick = (car: MapCar) => {
    setList(null);
    setSelected([car]);
    if (onMap(car)) map.current?.focus(car, 16);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <MapCanvas key={shownData} ref={map} initial={bounds} onPress={() => setSelected(null)}>
          {spots.map((spot) => (
            <MapPin
              key={spot.key}
              point={spot}
              count={spot.cars.length}
              selected={spot.key === selectedKey}
              label={spot.cars.length > 1 ? `${spot.cars.length} سيارات في موقع واحد` : `سيارة ${formatPlate(spot.cars[0]!.plate)}`}
              onPress={() => setSelected(spot.cars)}
            />
          ))}
        </MapCanvas>

        <View pointerEvents="box-none" style={{ position: 'absolute', top: spacing.md, start: spacing.md, end: spacing.md, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          <View style={{ gap: spacing.sm }}>
            <MapButtons actions={[{ icon: 'crosshairs-gps', label: 'موقعي', onPress: () => void showMe() }]} />
            <MapButtons
              actions={[
                { icon: 'plus', label: 'تكبير', onPress: () => void map.current?.zoomBy(1) },
                { icon: 'minus', label: 'تصغير', onPress: () => void map.current?.zoomBy(-1) },
              ]}
            />
          </View>
          <View pointerEvents="box-none" style={{ flex: 1, gap: spacing.sm }}>
            {query.isFetching || measuring ? (
              <Floating>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} accessibilityLiveRegion="polite">
                  <ActivityIndicator size="small" color={colors.primary} />
                  <AppText variant="label" weight="bold" style={{ flex: 1 }}>
                    {measuring ? 'جارٍ حساب المسافة إلى السيارات…' : 'جارٍ تحديث الخريطة…'}
                  </AppText>
                </View>
              </Floating>
            ) : null}
            {query.isError && !query.isFetching ? (
              <Message icon="cloud-off-outline" tone="danger" text={query.error.message} action="إعادة المحاولة" onPress={() => void query.refetch()} />
            ) : query.isSuccess && !query.data ? (
              source === 'file' ? (
                <Message
                  icon="file-marker-outline"
                  tone="teal"
                  text={canManage ? 'لا يوجد ملف خريطة مرفوع' : 'لا يوجد ملف خريطة مرفوع. يرفعه المشرف.'}
                  action={canManage ? 'رفع ملف' : 'تحديث'}
                  onPress={() => (canManage ? setUploading(true) : void refresh())}
                />
              ) : (
                <Message icon="layers-off-outline" tone="warning" text="لا توجد عملية فرز مكتملة بعد" action="تحديث" onPress={() => void refresh()} />
              )
            ) : query.data && !cars.length ? (
              <Message icon="car-off" tone="warning" text={onlyMine ? 'لا توجد سيارات مسجلة باسمك في هذا الفرز.' : 'لا توجد سيارات في هذا المصدر.'} />
            ) : null}
            {skipped.length && !skippedSeen && !selected ? (
              <SkippedCard cars={skipped} onOpen={() => setList({ nearest: false, tab: 'noCoords' })} onClose={() => setSkippedSeen(true)} />
            ) : null}
          </View>
        </View>

        {selected ? (
          <View pointerEvents="box-none" style={{ position: 'absolute', top: 72, start: spacing.md, end: spacing.md, bottom: spacing.sm, justifyContent: 'flex-end' }}>
            <CarCard cars={selected} distance={selectedKey ? distances?.get(selectedKey) : undefined} onClose={() => setSelected(null)} />
          </View>
        ) : null}
      </View>

      <View
        style={{
          gap: spacing.sm,
          padding: spacing.md,
          borderTopWidth: 1,
          borderColor: colors.border,
          borderTopStartRadius: radius.xl,
          borderTopEndRadius: radius.xl,
          backgroundColor: colors.surface,
          boxShadow: shadows.float,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 }}>
          <Icon name="car" size={20} color="danger" />
          <AppText variant="label" weight="bold" style={{ flex: 1 }}>{`${formatNumber(located)} سيارة على الخريطة`}</AppText>
          {source === 'latest' ? (
            <Chip
              label="سياراتي فقط"
              icon="account-outline"
              selected={mine}
              onPress={() => {
                setMine((v) => !v);
                setSelected(null);
              }}
            />
          ) : null}
        </View>
        <Choices<Source>
          role="tab"
          options={[
            ['latest', 'أحدث فرز', 'clock-outline'],
            ['file', file?.fileName ?? 'ملف الخريطة', 'file-marker-outline'],
          ]}
          value={source}
          onChange={change}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <IconButton icon="fit-to-page-outline" label="عرض كل السيارات" disabled={!bounds} onPress={showAll} />
          <IconButton icon="refresh" label="تحديث الخريطة" disabled={query.isFetching} onPress={() => void refresh()} />
          {canManage ? <IconButton icon="file-upload-outline" label={file ? 'استبدال ملف الخريطة' : 'رفع ملف خريطة'} tone="teal" onPress={() => setUploading(true)} /> : null}
          {canManage && file ? <IconButton icon="trash-can-outline" label="حذف ملف الخريطة" tone="danger" onPress={() => void removeFile()} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={source === 'file' ? 'سيارات الملف' : 'سيارات الفرز'}
            icon="format-list-bulleted"
            variant="secondary"
            disabled={!cars.length}
            onPress={() => {
              tick.selection();
              setList({ nearest: false, tab: 'onMap' });
            }}
            style={{ flex: 1, paddingHorizontal: spacing.sm }}
          />
          <Button label="الأقرب لموقعي" icon="navigation-variant" variant="teal" disabled={!spots.length} loading={measuring} onPress={() => void openNearest()} style={{ flex: 1, paddingHorizontal: spacing.sm }} />
        </View>
      </View>

      {list ? (
        <CarsListSheet
          key={list.nearest ? 'nearest' : 'all'}
          title={list.nearest ? 'السيارات الأقرب لموقعك' : source === 'file' ? sourceName : 'نتائج أحدث عملية فرز'}
          cars={cars}
          startTab={list.tab}
          distances={distances}
          nearest={list.nearest}
          onNearest={() => {
            // Finding the user may ask something, and iOS shows one popup at a time.
            setList(null);
            afterPopup(() => void openNearest());
          }}
          onAll={() => setList({ nearest: false, tab: 'onMap' })}
          onPick={pick}
          onClose={() => setList(null)}
        />
      ) : null}
      {uploading ? (
        <MapFileSheet
          file={file}
          onClose={() => setUploading(false)}
          onUploaded={() => {
            setUploading(false);
            change('file');
          }}
        />
      ) : null}
    </View>
  );
}

/** A box floating over the map. */
function Floating({ children, edge }: { children: React.ReactNode; edge?: string }) {
  const { colors, radius, spacing, shadows } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.2, borderColor: edge ?? colors.border, backgroundColor: colors.surface, boxShadow: shadows.float }}>{children}</View>
  );
}

function Message({ icon, tone, text, action, onPress }: { icon: IconName; tone: 'danger' | 'warning' | 'teal'; text: string; action?: string; onPress?: () => void }) {
  return (
    <Floating>
      <View accessibilityRole="alert" style={{ alignItems: 'center' }}>
        <Icon name={icon} size={32} color={tone} />
        <AppText variant="label" weight="bold" align="center">
          {text}
        </AppText>
      </View>
      {action ? <Button label={action} size="sm" variant="teal" onPress={onPress} /> : null}
    </Floating>
  );
}

/** Cars that have no place, and a few of their names; opens the list of them. */
function SkippedCard({ cars, onOpen, onClose }: { cars: MapCar[]; onOpen: () => void; onClose: () => void }) {
  const { colors, spacing } = useTheme();
  const names = cars.slice(0, 3).map((c) => formatPlate(c.plate));
  return (
    <Floating edge={`${colors.warning}80`}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <Icon name="alert-outline" color="warning" />
        <Pressable accessibilityRole="button" accessibilityLabel="عرض السيارات بدون إحداثيات" onPress={onOpen} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}>
          <AppText variant="label" weight="bold">{`${formatNumber(cars.length)} بدون إحداثيات، لا تظهر على الخريطة`}</AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={2}>
            {`${names.join(' • ')}${cars.length > names.length ? ' …' : ''}`}
          </AppText>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="إخفاء التنبيه" hitSlop={12} onPress={onClose}>
          <Icon name="close" size={18} color="textMuted" />
        </Pressable>
      </View>
    </Floating>
  );
}
