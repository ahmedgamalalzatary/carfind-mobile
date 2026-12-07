// Settings (contract 12): theme, alert sound and vibration tests, push on/off, GPS state with the
// phone's settings, app info (user, role, subscription, version, server) and the guidelines.
import * as Application from 'expo-application';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, Vibration, View } from 'react-native';

import { ActionBar, AppText, Banner, Button, Card, Choices, Divider, Field, IconTile, LabeledSwitch, ListHeading, SectionHeader, SelectRow, useToast } from '@/components/ui';
import { SubscriptionSummary } from '@/features/account/SubscriptionBanner';
import { ROLE_LABELS } from '@/features/auth/types';
import { ServerStatus } from '@/features/foundation/ServerStatus';
import { push } from '@/features/push';
import { alerts, VIBRATION } from '@/lib/alerts';
import { useSession } from '@/stores/session';
import { useSettings, type ThemePreference } from '@/stores/settings';
import { useTheme } from '@/theme';

import { firebaseMessaging } from '../push/native';

type Gps = 'checking' | 'ok' | 'off' | 'denied';

const GPS_TEXT: Record<Gps, string> = {
  checking: 'جارٍ الفحص…',
  ok: 'الموقع يعمل والإذن ممنوح',
  off: 'خدمة الموقع مغلقة في الهاتف',
  denied: 'لم يُمنح التطبيق إذن الموقع',
};

async function readGps(): Promise<Gps> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) return 'off';
    return (await Location.getForegroundPermissionsAsync()).granted ? 'ok' : 'denied';
  } catch {
    return 'off';
  }
}

export function SettingsScreen() {
  const { spacing } = useTheme();
  const toast = useToast();
  const user = useSession((s) => s.session?.user);
  const theme = useSettings((s) => s.themePreference);
  const setTheme = useSettings((s) => s.setThemePreference);
  const pushEnabled = useSettings((s) => s.pushEnabled);
  const pushAvailable = firebaseMessaging.available();
  const [pushBusy, setPushBusy] = useState(false);
  const [gps, setGps] = useState<Gps>('checking');

  useEffect(() => {
    void readGps().then(setGps);
    // Coming back from the phone's settings reads it again.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readGps().then(setGps);
    });
    return () => sub.remove();
  }, []);

  const togglePush = async (on: boolean) => {
    setPushBusy(true);
    try {
      if (!on) {
        await push.disable();
        toast.show('أُوقفت الإشعارات على هذا الهاتف.', 'info');
        return;
      }
      const result = await push.enable();
      if (result === 'on') toast.show('فُعّلت الإشعارات.', 'success');
      else if (result === 'denied') toast.show('لم يُسمح بالإشعارات. فعّلها من إعدادات الهاتف.', 'error');
      else toast.show('تعذّر تفعيل الإشعارات الآن. حاول لاحقاً.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const version = `${Application.nativeApplicationVersion ?? '—'} (${Application.nativeBuildVersion ?? '—'})`;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <ListHeading title="المظهر" />
      <Card>
        <SectionHeader plain title="وضع الألوان" subtitle="فاتح للنهار، داكن لليل" icon="theme-light-dark" tone="warning" />
        <Choices<ThemePreference>
          role="radio"
          options={[
            ['system', 'حسب الهاتف'],
            ['light', 'فاتح'],
            ['dark', 'داكن'],
          ]}
          value={theme}
          onChange={setTheme}
        />
      </Card>

      <ListHeading title="التنبيهات" />
      <Card>
        <SectionHeader plain title="صوت التنبيه" subtitle="صوت اللوحة المطلوبة يعمل حتى في الوضع الصامت، مع اهتزاز قوي." icon="volume-high" tone="teal" />
        <ActionBar
          actions={[
            { label: 'تجربة الصوت', accessibilityLabel: 'تجربة صوت التنبيه', icon: 'play-circle-outline', onPress: () => void alerts.wanted() },
            { label: 'إيقاف', accessibilityLabel: 'إيقاف التنبيه', icon: 'stop-circle-outline', tone: 'danger', onPress: () => alerts.stop() },
            { label: 'الاهتزاز', accessibilityLabel: 'تجربة الاهتزاز', icon: 'vibrate', tone: 'teal', onPress: () => Vibration.vibrate([...VIBRATION.strong]) },
          ]}
        />
        <Divider />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconTile name="bell-ring-outline" tone="violet" />
          <View style={{ flex: 1 }}>
            <LabeledSwitch
              label="الإشعارات"
              hint={pushAvailable ? 'تذكيرات الاشتراك، تنبيهات الشهادات، ورسائل إدارة النظام.' : undefined}
              value={pushAvailable && pushEnabled}
              onChange={(v) => void togglePush(v)}
              disabled={!pushAvailable || pushBusy}
            />
          </View>
        </View>
        {pushAvailable ? null : <Banner tone="info" message="الإشعارات غير متاحة في هذه النسخة من التطبيق." />}
      </Card>

      <ListHeading title="الموقع (GPS)" />
      <Card tone={gps === 'ok' ? 'success' : gps === 'checking' ? 'default' : 'warning'}>
        <SectionHeader plain title={GPS_TEXT[gps]} icon="map-marker-outline" tone={gps === 'ok' || gps === 'checking' ? 'primary' : 'warning'} />
        <Button label="فتح إعدادات الهاتف" icon="cog-outline" size="sm" variant="secondary" onPress={() => void Linking.openSettings()} />
      </Card>

      <ListHeading title="عن التطبيق" />
      <Card>
        <Field label="المستخدم" value={user?.fullName} />
        <Field label="الدور" value={user ? ROLE_LABELS[user.role] : null} />
        <Field label="الإصدار" value={version} />
        <View style={{ gap: spacing.xs }}>
          <AppText color="textMuted">الاشتراك</AppText>
          <SubscriptionSummary />
        </View>
      </Card>

      <ServerStatus />

      <SelectRow role="button" label="الإرشادات" subtitle="خطوات العمل ونصائح الاستخدام" icon="book-open-variant" tone="teal" selected={false} onPress={() => router.push('/guidelines')} />
    </ScrollView>
  );
}
