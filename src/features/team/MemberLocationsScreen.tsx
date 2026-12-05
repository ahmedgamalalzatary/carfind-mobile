// Member locations (contract 11): one snapshot on request, never tracking. The available members
// go on the map (focus, fit all, copy, Google Maps); the rest are listed with the likely reason.
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, Button, Card, EmptyState, useToast } from '@/components/ui';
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
      <AppText color="textMuted">يُطلب موقع كل عضو مرة واحدة الآن فقط، ولا يُتتبع أحد ولا تُحفظ المواقع.</AppText>
      <Button label={wait > 0 ? `انتظر ${wait} ث` : 'طلب المواقع'} onPress={() => void request()} loading={busy} disabled={wait > 0} fullWidth />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      {snapshot ? (
        snapshot.members.length === 0 ? (
          <EmptyState title="لا يوجد أعضاء في مجموعتك" hint="يضيف المشرف العام الأعضاء إلى المجموعة." />
        ) : (
          <>
            <AppText weight="bold">{`${formatNumber(located.length)} متاح • ${formatNumber(missing.length)} غير متاح`}</AppText>
            <AppText variant="caption" color="textMuted">{`وقت الطلب: ${formatDateTime(snapshot.at)}`}</AppText>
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
                </View>
                <Button label="عرض الكل" size="sm" variant="secondary" onPress={() => region && map.current?.animateToRegion(region)} />
                {located.map((m, i) => (
                  <Card key={i}>
                    <AppText weight="bold">{m.fullName}</AppText>
                    <AppText color="textMuted">{coordinatesText(m)}</AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <Button label="تركيز" size="sm" variant="secondary" onPress={() => focus(m)} accessibilityLabel={`تركيز على ${m.fullName}`} />
                      <Button label="نسخ الإحداثيات" size="sm" variant="ghost" onPress={() => void copy(m)} accessibilityLabel={`نسخ إحداثيات ${m.fullName}`} />
                      <Button
                        label="خرائط Google"
                        size="sm"
                        variant="ghost"
                        onPress={() => void Linking.openURL(googleMapsLink(m))}
                        accessibilityLabel={`خرائط Google لـ ${m.fullName}`}
                      />
                    </View>
                  </Card>
                ))}
              </>
            ) : null}
            {missing.length ? (
              <Card>
                <AppText weight="bold">غير متاحين</AppText>
                {missing.map((m, i) => (
                  <AppText key={i}>{m.fullName}</AppText>
                ))}
                <AppText variant="caption" color="textMuted">
                  {UNAVAILABLE_REASON}
                </AppText>
              </Card>
            ) : null}
          </>
        )
      ) : null}
    </ScrollView>
  );
}
