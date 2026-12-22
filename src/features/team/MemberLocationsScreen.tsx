// Member locations (contract 11), the first app's page: one snapshot on request, never tracking. The map fills the
// page with a named mark for each member who answered; a tapped one opens its card; the panel at the foot counts
// who answered and who did not, and opens into the list.
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Avatar, Badge, Banner, Button, EmptyState, Icon, IconButton, IconTile, useToast } from '@/components/ui';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { MapButtons } from '@/features/maps/MapButton';
import { MapCanvas, MemberPin, type MapCanvasRef } from '@/features/maps/MapCanvas';
import { fitBounds, googleMapsLink } from '@/features/maps/rules';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useBackCloses } from '@/lib/useBackCloses';
import { useTheme } from '@/theme';

import { requestMemberLocations } from './api';
import { coordinatesText, cooldownSeconds, UNAVAILABLE_REASON, type MemberLocation } from './rules';

type Located = { fullName: string; latitude: number; longitude: number };

export function MemberLocationsScreen() {
  const { colors, radius, spacing, shadows } = useTheme();
  const toast = useToast();
  const getFix = useLocationGuard();
  const map = useRef<MapCanvasRef>(null);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<{ at: Date; members: MemberLocation[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [selected, setSelected] = useState<Located | null>(null);
  useBackCloses(selected !== null, useCallback(() => setSelected(null), []));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const request = async () => {
    tick.medium();
    setBusy(true);
    setProblem(null);
    try {
      const members = await requestMemberLocations(api());
      setSnapshot({ at: new Date(), members });
      setSelected(null);
      // Nobody on the map: the list says who and why.
      setOpen(!members.some((m) => m.isAvailable));
    } catch (error) {
      const apiError = toApiError(error);
      const seconds = apiError.status === 429 ? cooldownSeconds(apiError.serverMessage ?? apiError.message) : null;
      if (seconds) setWait(seconds);
      else setProblem(apiError.message);
    } finally {
      setBusy(false);
    }
  };

  const located: Located[] = (snapshot?.members ?? []).flatMap((m) =>
    m.isAvailable && m.latitude !== null && m.longitude !== null ? [{ fullName: m.fullName, latitude: m.latitude, longitude: m.longitude }] : [],
  );
  const missing = (snapshot?.members ?? []).filter((m) => !(m.isAvailable && m.latitude !== null && m.longitude !== null));
  const bounds = fitBounds(located);

  const select = (m: Located) => {
    setOpen(false);
    setSelected(m);
    map.current?.focus(m, 16);
  };
  const showMe = async () => {
    const fix = await getFix();
    if (fix) map.current?.showMe(fix);
  };
  const copy = (m: Located) => {
    tick.selection();
    void Clipboard.setStringAsync(coordinatesText(m)).then(() => toast.show('تم نسخ الإحداثيات.', 'success'));
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border }}>
        <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
          {snapshot ? `لقطة لحظية • ${formatDateTime(snapshot.at)}` : 'لقطة واحدة لأماكن الفريق الآن. لا يُتتبع أحد ولا تُحفظ المواقع.'}
        </AppText>
        <Button label={wait > 0 ? `انتظر ${wait} ث` : 'طلب المواقع'} icon={wait > 0 ? 'timer-outline' : 'refresh'} size="sm" onPress={() => void request()} loading={busy} disabled={wait > 0} />
      </View>

      <View style={{ flex: 1 }}>
        {/* Each snapshot opens on its members. */}
        <MapCanvas key={snapshot?.at.getTime() ?? 0} ref={map} initial={bounds} onPress={() => setSelected(null)}>
          {located.map((m, i) => (
            <MemberPin
              key={i}
              point={m}
              name={m.fullName}
              selected={selected?.fullName === m.fullName && selected.latitude === m.latitude && selected.longitude === m.longitude}
              onPress={() => {
                tick.selection();
                setSelected(m);
              }}
            />
          ))}
        </MapCanvas>

        <View pointerEvents="box-none" style={{ position: 'absolute', top: spacing.md, start: spacing.md, end: spacing.md, gap: spacing.sm }}>
          {busy ? (
            <View
              accessibilityLiveRegion="polite"
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.2, borderColor: `${colors.primary}80`, backgroundColor: colors.surface, boxShadow: shadows.float }}
            >
              <ActivityIndicator color={colors.primary} />
              <AppText variant="label" weight="semibold" style={{ flex: 1 }}>
                نطلب الموقع من هواتف الأعضاء وننتظر ردها…
              </AppText>
            </View>
          ) : null}
          {problem ? <Banner tone="danger" message={problem} onDismiss={() => setProblem(null)} /> : null}
        </View>

        <View pointerEvents="box-none" style={{ position: 'absolute', start: spacing.md, end: spacing.md, bottom: spacing.md, gap: spacing.md }}>
          <View style={{ alignSelf: 'flex-start', gap: spacing.sm }}>
            <MapButtons tone="info" actions={[{ icon: 'crosshairs-gps', label: 'موقعي', onPress: () => void showMe() }]} />
            <MapButtons tone="primary" actions={[{ icon: 'account-group', label: 'عرض كل الأعضاء', disabled: !bounds, onPress: () => bounds && map.current?.fit(bounds) }]} />
            <MapButtons
              tone="primary"
              actions={[
                { icon: 'plus', label: 'تكبير', onPress: () => void map.current?.zoomBy(1) },
                { icon: 'minus', label: 'تصغير', onPress: () => void map.current?.zoomBy(-1) },
              ]}
            />
          </View>
          {selected ? (
            <View
              accessibilityLabel={`بطاقة ${selected.fullName}`}
              style={{ gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1.5, borderColor: `${colors.primary}80`, backgroundColor: colors.surface, boxShadow: shadows.float }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <IconTile name="map-marker-account" />
                <View style={{ flex: 1 }}>
                  <AppText weight="bold">{selected.fullName}</AppText>
                  <AppText variant="caption" weight="semibold" color="primaryText">
                    أرسل هاتفه موقعه في هذه اللقطة
                  </AppText>
                </View>
                <IconButton icon="close" label="إغلاق البطاقة" onPress={() => setSelected(null)} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="caption" color="textMuted" align="center" style={{ flex: 1, writingDirection: 'ltr' }}>
                  {coordinatesText(selected)}
                </AppText>
                <IconButton icon="content-copy" label={`نسخ إحداثيات ${selected.fullName}`} tone="info" onPress={() => copy(selected)} />
                <Button label="خرائط Google" icon="google-maps" size="sm" onPress={() => void Linking.openURL(googleMapsLink(selected)).catch(() => undefined)} />
              </View>
            </View>
          ) : null}
        </View>
      </View>

      {snapshot ? (
        <View style={{ maxHeight: '50%', borderTopWidth: 1, borderColor: colors.border, borderTopStartRadius: radius.xl, borderTopEndRadius: radius.xl, backgroundColor: colors.surface, boxShadow: shadows.float }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={open ? 'إخفاء القائمة' : 'عرض قائمة الأعضاء'}
            accessibilityState={{ expanded: open }}
            onPress={() => {
              tick.selection();
              setOpen((v) => !v);
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg }}
          >
            <Badge text={`${formatNumber(located.length)} متاح`} tone="success" icon="map-marker" />
            <Badge text={`${formatNumber(missing.length)} غير متاح`} tone="danger" icon="map-marker-off" />
            <AppText variant="caption" weight="semibold" color="textMuted" numberOfLines={1} align="end" style={{ flex: 1 }}>
              {open ? 'إخفاء القائمة' : 'قائمة الأعضاء'}
            </AppText>
            <Icon name={open ? 'chevron-down' : 'chevron-up'} color="textMuted" />
          </Pressable>
          {open ? (
            <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}>
              {!snapshot.members.length ? <EmptyState icon="account-group-outline" title="لا يوجد أعضاء في مجموعتك" hint="يضيف المشرف العام الأعضاء إلى المجموعة." /> : null}
              {located.length ? (
                <AppText variant="label" weight="bold" color="primaryText">{`الأعضاء المتاحون على الخريطة (${formatNumber(located.length)})`}</AppText>
              ) : null}
              {located.map((m, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`تركيز على ${m.fullName}`}
                  onPress={() => {
                    tick.selection();
                    select(m);
                  }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: `${colors.primary}40`, opacity: pressed ? 0.6 : 1 })}
                >
                  <Avatar size={36} />
                  <View style={{ flex: 1 }}>
                    <AppText weight="bold">{m.fullName}</AppText>
                    <AppText variant="caption" color="textMuted">
                      {coordinatesText(m)}
                    </AppText>
                  </View>
                  <Icon name="image-filter-center-focus" color="primary" size={24} />
                </Pressable>
              ))}
              {missing.length ? (
                <>
                  <AppText variant="label" weight="bold" color="danger">{`غير متاحين (${formatNumber(missing.length)})`}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {UNAVAILABLE_REASON}
                  </AppText>
                </>
              ) : null}
              {missing.map((m, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
                  <Icon name="account-off-outline" color="danger" size={24} />
                  <AppText weight="semibold">{m.fullName}</AppText>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
