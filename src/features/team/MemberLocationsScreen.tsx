// Member locations (contract 11): one snapshot on request, never tracking. The available members
// go on the map (focus, fit all, copy, Google Maps); the rest are listed with the likely reason.
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Avatar, Badge, Banner, Button, Card, EmptyState, ListHeading, SectionHeader, useToast } from '@/components/ui';
import { MapButton } from '@/features/maps/MapButton';
import { fitRegion, googleMapsLink } from '@/features/maps/rules';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { requestMemberLocations } from './api';
import { coordinatesText, cooldownSeconds, UNAVAILABLE_REASON, type MemberLocation } from './rules';

const PROVIDER = Platform.OS === 'android' || Constants.expoConfig?.extra?.googleMapsOnIos ? PROVIDER_GOOGLE : undefined;
type Located = { fullName: string; latitude: number; longitude: number };

export function MemberLocationsScreen() {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const map = useRef<MapView>(null);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<{ at: Date; members: MemberLocation[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const request = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setSnapshot({ at: new Date(), members: await requestMemberLocations(api()) });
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
  const region = fitRegion(located);

  const focus = (m: Located) => map.current?.animateToRegion({ latitude: m.latitude, longitude: m.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 });
  const copy = async (m: Located) => {
    await Clipboard.setStringAsync(coordinatesText(m));
    toast.show('تم نسخ الإحداثيات.', 'success');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <SectionHeader
        title="لقطة لحظية لأماكن الفريق"
        subtitle="يُطلب موقع كل عضو مرة واحدة الآن فقط، ولا يُتتبع أحد ولا تُحفظ المواقع."
        icon="map-marker-account-outline"
        tone="teal"
      />
      <Button label={wait > 0 ? `انتظر ${wait} ث` : 'طلب المواقع'} icon="refresh" onPress={() => void request()} loading={busy} disabled={wait > 0} fullWidth />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      {snapshot ? (
        snapshot.members.length === 0 ? (
          <EmptyState title="لا يوجد أعضاء في مجموعتك" hint="يضيف المشرف العام الأعضاء إلى المجموعة." />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <Badge text={`${formatNumber(located.length)} متاح`} tone="success" icon="map-marker" />
              <Badge text={`${formatNumber(missing.length)} غير متاح`} tone="danger" icon="map-marker-off" />
              <Badge text={`وقت الطلب: ${formatDateTime(snapshot.at)}`} icon="clock-outline" />
            </View>
            {located.length ? (
              <>
                <View style={{ height: 360, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
                  <MapView ref={map} provider={PROVIDER} style={{ flex: 1 }} initialRegion={region ?? undefined}>
                    {located.map((m, i) => (
                      <Marker
                        key={i}
                        coordinate={{ latitude: m.latitude, longitude: m.longitude }}
                        title={m.fullName}
                        pinColor={colors.primary}
                        accessibilityLabel={`موقع ${m.fullName}`}
                        onPress={() => focus(m)}
                      />
                    ))}
                  </MapView>
                  <View style={{ position: 'absolute', top: spacing.md, start: spacing.md }}>
                    <MapButton icon="fit-to-page-outline" label="عرض الكل" onPress={() => region && map.current?.animateToRegion(region)} />
                  </View>
                </View>
                <ListHeading title={`الأعضاء المتاحون على الخريطة (${formatNumber(located.length)})`} />
                {located.map((m, i) => (
                  <Card key={i}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                      <Avatar active size={40} />
                      <View style={{ flex: 1 }}>
                        <AppText weight="bold">{m.fullName}</AppText>
                        <AppText variant="caption" color="textMuted">
                          {coordinatesText(m)}
                        </AppText>
                      </View>
                    </View>
                    <ActionBar
                      actions={[
                        { label: 'تركيز', accessibilityLabel: `تركيز على ${m.fullName}`, icon: 'image-filter-center-focus', onPress: () => focus(m) },
                        { label: 'نسخ الإحداثيات', accessibilityLabel: `نسخ إحداثيات ${m.fullName}`, icon: 'content-copy', tone: 'info', onPress: () => void copy(m) },
                        { label: 'خرائط Google', accessibilityLabel: `خرائط Google لـ ${m.fullName}`, icon: 'google-maps', tone: 'teal', onPress: () => void Linking.openURL(googleMapsLink(m)) },
                      ]}
                    />
                  </Card>
                ))}
              </>
            ) : null}
            {missing.length ? (
              <Card style={{ borderColor: `${colors.danger}55` }}>
                <SectionHeader title="غير متاحين" subtitle={UNAVAILABLE_REASON} icon="account-off-outline" tone="danger" />
                {missing.map((m, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <Avatar active={false} size={34} />
                    <AppText weight="semibold">{m.fullName}</AppText>
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        )
      ) : null}
    </ScrollView>
  );
}
