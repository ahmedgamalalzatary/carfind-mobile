// Settings (contract 12), the first app's sheet: the look, the alert sound and vibration tried out, push
// on/off, GPS with the phone's settings, what this app is (user, role, subscription, version, server),
// and the guide. Messages stay inside it: a toast would be hidden behind the sheet.
import * as Application from 'expo-application';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Linking, Platform, Vibration, View } from 'react-native';

import { AppText, Banner, Button, Divider, Field, Icon, LabeledSwitch, Sheet, type IconName } from '@/components/ui';
import { SubscriptionField } from '@/features/account/SubscriptionCard';
import { ROLE_LABELS } from '@/features/auth/types';
import { ServerStatus } from '@/features/foundation/ServerStatus';
import { push } from '@/features/push';
import { firebaseMessaging } from '@/features/push/native';
import { alerts, VIBRATION, WANTED_MAX_MS } from '@/lib/alerts';
import { tick } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useTheme, type ColorTokens } from '@/theme';

type Gps = 'checking' | 'ok' | 'off' | 'denied';

const GPS: Record<Gps, { text: string; color: keyof ColorTokens }> = {
  checking: { text: 'جارٍ الفحص…', color: 'textSubtle' },
  ok: { text: 'الموقع يعمل والإذن ممنوح', color: 'primary' },
  off: { text: 'خدمة الموقع مغلقة في الهاتف', color: 'warning' },
  denied: { text: 'لم يُمنح التطبيق إذن الموقع', color: 'warning' },
};

async function readGps(): Promise<Gps> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) return 'off';
    return (await Location.getForegroundPermissionsAsync()).granted ? 'ok' : 'denied';
  } catch {
    return 'off';
  }
}

/** The page that fixes it: the app's own for a permission, the phone's location switch otherwise (Android). */
async function openGpsSettings(gps: Gps) {
  if (Platform.OS === 'android' && gps !== 'denied') {
    try {
      await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      return;
    } catch {
      // This phone has no such page: the app's settings will do.
    }
  }
  await Linking.openSettings();
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { colors, spacing } = useTheme();
  const user = useSession((s) => s.session?.user);
  const version = `${Application.nativeApplicationVersion ?? '—'} (${Application.nativeBuildVersion ?? '—'})`;

  return (
    <Sheet visible title="إعدادات وتفضيلات التطبيق" icon="cog" onClose={onClose}>
      <Section title="المظهر">
        <ThemeRows />
      </Section>

      <Section title="التنبيهات والإشعارات">
        <SoundRow />
        <Divider />
        <Row icon="vibrate" color="primary">
          <RowText title="الاهتزاز" about="اهتزاز اللوحة المطلوبة" />
          <Button label="تجربة" accessibilityLabel="تجربة الاهتزاز" size="sm" variant="secondary" onPress={() => Vibration.vibrate([...VIBRATION.strong])} />
        </Row>
        <Divider />
        <PushRow />
      </Section>

      <Section title="الموقع (GPS)">
        <GpsRow />
      </Section>

      <Section title="معلومات المنظومة والاشتراك">
        <Field label="المستخدم الحالي" value={user?.fullName} />
        <Field label="نوع الحساب" value={user ? ROLE_LABELS[user.role] : null} />
        <SubscriptionField />
        <Field label="إصدار التطبيق" value={version} />
        <ServerStatus />
      </Section>

      <View style={{ gap: spacing.sm }}>
        <Button
          label="دليل استخدام المنظومة والإرشادات"
          icon="book-open-variant"
          variant="secondary"
          onPress={() => {
            onClose();
            router.push('/guidelines');
          }}
          fullWidth
        />
        <Button label="إغلاق الإعدادات" variant="quiet" onPress={onClose} fullWidth style={{ backgroundColor: colors.surfaceRaised }} />
      </View>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <AppText variant="caption" weight="bold" color="textMuted" accessibilityRole="header" style={{ paddingHorizontal: spacing.xs }}>
        {title}
      </AppText>
      <View style={{ gap: spacing.sm + 2, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>{children}</View>
    </View>
  );
}

function Row({ icon, color, children }: { icon: IconName; color: keyof ColorTokens; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Icon name={icon} size={22} color={color} />
      {children}
    </View>
  );
}

function RowText({ title, about }: { title: string; about: string }) {
  return (
    <View style={{ flex: 1 }}>
      <AppText weight="semibold">{title}</AppText>
      <AppText variant="caption" color="textMuted">
        {about}
      </AppText>
    </View>
  );
}

/** The first app's day / night switch, and following the phone, which only this app can. */
function ThemeRows() {
  const { scheme } = useTheme();
  const preference = useSettings((s) => s.themePreference);
  const setTheme = useSettings((s) => s.setThemePreference);
  const dark = scheme === 'dark';
  return (
    <>
      <Row icon={dark ? 'weather-night' : 'white-balance-sunny'} color={dark ? 'primary' : 'warning'}>
        <View style={{ flex: 1 }}>
          <LabeledSwitch
            label={dark ? 'الوضع الليلي' : 'الوضع النهاري'}
            hint={dark ? 'مناسب للإضاءة المنخفضة' : 'مناسب للإضاءة العالية'}
            accessibilityLabel="الوضع الداكن"
            value={dark}
            onChange={(on) => {
              tick.light();
              setTheme(on ? 'dark' : 'light');
            }}
          />
        </View>
      </Row>
      <Divider />
      <Row icon="theme-light-dark" color="textMuted">
        <View style={{ flex: 1 }}>
          <LabeledSwitch
            label="حسب وضع الهاتف"
            hint="يتبدل مع الهاتف بين النهاري والليلي"
            value={preference === 'system'}
            onChange={(on) => {
              tick.light();
              setTheme(on ? 'system' : scheme);
            }}
          />
        </View>
      </Row>
    </>
  );
}

/** The real alarm, sound and vibration. The button stops it, and so does leaving the sheet. */
function SoundRow() {
  const { colors } = useTheme();
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => setPlaying(false), WANTED_MAX_MS);
    return () => {
      clearTimeout(timer);
      alerts.stop();
    };
  }, [playing]);

  return (
    <Row icon="volume-high" color="teal">
      <RowText title="صوت اللوحة المطلوبة" about="يعمل حتى في الوضع الصامت، مع اهتزاز قوي" />
      {playing ? (
        <Button label="إيقاف" accessibilityLabel="إيقاف التنبيه" size="sm" variant="dangerOutline" onPress={() => setPlaying(false)} />
      ) : (
        <Button
          label="تجربة"
          accessibilityLabel="تجربة صوت التنبيه"
          size="sm"
          variant="secondary"
          onPress={() => {
            void alerts.wanted();
            setPlaying(true);
          }}
          style={{ borderColor: colors.teal }}
        />
      )}
    </Row>
  );
}

function PushRow() {
  const enabled = useSettings((s) => s.pushEnabled);
  const available = firebaseMessaging.available();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const on = available && enabled;

  const toggle = async (next: boolean) => {
    tick.light();
    setProblem(null);
    setBusy(true);
    try {
      if (!next) {
        await push.disable();
        return;
      }
      const result = await push.enable();
      if (result === 'denied') setProblem('لم يُسمح بالإشعارات. فعّلها من إعدادات الهاتف.');
      else if (result !== 'on') setProblem('تعذّر تفعيل الإشعارات الآن. حاول لاحقاً.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Row icon={on ? 'bell-ring' : 'bell-off'} color={on ? 'primary' : 'textSubtle'}>
        <View style={{ flex: 1 }}>
          <LabeledSwitch
            label="إشعارات النظام"
            hint={!available ? 'الإشعارات غير متاحة في هذه النسخة من التطبيق.' : on ? 'تصلك تذكيرات الاشتراك ورسائل إدارة النظام' : 'لن تصلك إشعارات على هذا الهاتف'}
            accessibilityLabel="الإشعارات"
            value={on}
            onChange={(v) => void toggle(v)}
            disabled={!available || busy}
          />
        </View>
      </Row>
      {problem ? <Banner tone="warning" message={problem} /> : null}
    </>
  );
}

function GpsRow() {
  const [gps, setGps] = useState<Gps>('checking');

  useEffect(() => {
    void readGps().then(setGps);
    // Coming back from the phone's settings reads it again.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readGps().then(setGps);
    });
    return () => sub.remove();
  }, []);

  return (
    <Row icon="map-marker" color={GPS[gps].color}>
      <RowText title="الموقع في الهاتف" about={GPS[gps].text} />
      <Button label="فتح الإعدادات" accessibilityLabel="فتح إعدادات الموقع" size="sm" variant="ghost" onPress={() => void openGpsSettings(gps)} />
    </Row>
  );
}
