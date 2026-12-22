// The cards above the live table, as in the first app: the counters with the network speed and the search,
// the session details, the strip that sums them up, and the check files.
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Button, Card, CollapsibleCard, Icon, IconTile, Popup, SearchBox, SectionHeader, TextField, type IconName } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import type { GpsState, NetworkQuality } from './hooks';
import type { PingLevel } from './rules';
import { useLiveForm } from './store';

const NETWORK: Record<PingLevel, { tone: Tone; icon: IconName; explains: string }> = {
  excellent: { tone: 'primary', icon: 'signal-cellular-3', explains: 'الاتصال سريع وممتاز (أقل من 100 م.ث). تصل نتيجة كل لوحة فوراً.' },
  ok: { tone: 'warning', icon: 'signal-cellular-2', explains: 'الاتصال مقبول (أقل من 250 م.ث). قد تلاحظ تأخيراً بسيطاً بين نطق اللوحة وظهورها.' },
  weak: {
    tone: 'danger',
    icon: 'signal-cellular-1',
    explains: 'الاتصال ضعيف أو بعيد عن أبراج التغطية (250 م.ث أو أكثر). تأخر اللوحات سببه بطء نقل الصوت عبر الشبكة.',
  },
  offline: { tone: 'danger', icon: 'signal-off', explains: 'لا يصل الهاتف إلى الخادم الآن. تأكد من بيانات الهاتف أو الواي فاي.' },
};

const milliseconds = ({ ms }: NetworkQuality) => (ms === null ? null : `${formatNumber(ms)} ms`);

/** How fast the server answers, in the colour of its quality; opens the explanation. */
export function NetworkPill({ network, onPress }: { network: NetworkQuality; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const look = NETWORK[network.level];
  const { strong, soft } = toneColors(colors, look.tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`سرعة الشبكة: ${network.label}`}
      hitSlop={spacing.sm}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: `${strong}73`,
        backgroundColor: soft,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={look.icon} size={15} color={look.tone === 'neutral' ? 'textMuted' : look.tone} />
      <AppText variant="caption" weight="bold" style={{ color: toneInk(colors, look.tone), writingDirection: 'ltr' }}>
        {milliseconds(network) ?? network.label}
      </AppText>
    </Pressable>
  );
}

export function NetworkPopup({ network, onClose }: { network: NetworkQuality; onClose: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const look = NETWORK[network.level];
  const fact = (label: string, value: string, tone?: Tone) => (
    <View style={{ flex: 1, alignItems: 'center', gap: spacing.xxs }}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText variant="title" weight="bold" style={{ color: tone ? toneInk(colors, tone) : colors.text }}>
        {value}
      </AppText>
    </View>
  );
  return (
    <Popup onClose={onClose} footer={<Button label="حسناً" variant="secondary" onPress={onClose} fullWidth />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconTile name="speedometer" size={44} />
        <AppText variant="title" weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
          سرعة استجابة الشبكة
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
        {fact('زمن الاستجابة', milliseconds(network) ?? 'لا يوجد رد', look.tone)}
        <View style={{ width: 1, backgroundColor: colors.border }} />
        {fact('نوع الاتصال', network.type)}
      </View>
      <AppText variant="label" color="textMuted">
        {look.explains}
      </AppText>
    </Popup>
  );
}

/** How many plates were checked and how many are wanted, the network, and the search in the table. */
export function LiveTopBar({ counts, network, onNetwork, onSearch }: { counts: { total: number; wanted: number }; network: NetworkQuality; onNetwork: () => void; onSearch: (text: string) => void }) {
  const { colors, radius, spacing } = useTheme();
  const count = (icon: IconName, value: number, label: string, lit: boolean) => (
    <View accessible accessibilityLabel={`${label}: ${formatNumber(value)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      <Icon name={icon} size={17} color={lit ? 'primary' : 'textSubtle'} />
      <AppText variant="label" weight="heavy">
        {formatNumber(value)}
      </AppText>
    </View>
  );
  return (
    <Card style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, padding: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceRaised,
        }}
      >
        {count('car', counts.total, 'لوحات مفحوصة', true)}
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.textSubtle }} />
        {count('shield', counts.wanted, 'لوحات مطلوبة', counts.wanted > 0)}
      </View>
      <NetworkPill network={network} onPress={onNetwork} />
      {/* On a narrow phone the search drops under the counters instead of being squeezed. */}
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160 }}>
        <SearchBox onSearch={onSearch} placeholder="ابحث في اللوحات" />
      </View>
    </Card>
  );
}

export function LiveInfoCard({ open, onToggle, locked }: { open: boolean; onToggle: () => void; locked: boolean }) {
  const { spacing } = useTheme();
  const { info, setInfo } = useLiveForm();
  const pair = { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm } as const;
  return (
    <CollapsibleCard
      title="بيانات جلسة التشييك (اختيارية)"
      icon="tune-variant"
      open={open}
      onToggle={() => {
        tick.selection();
        onToggle();
      }}
    >
      <View style={pair}>
        <View style={{ flex: 1 }}>
          <TextField label="اسم المسجل" icon="account-outline" value={info.recorderName} onChangeText={(recorderName) => setInfo({ recorderName })} maxLength={200} editable={!locked} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="الحي" icon="city" value={info.district} onChangeText={(district) => setInfo({ district })} maxLength={150} editable={!locked} />
        </View>
      </View>
      <View style={pair}>
        <View style={{ flex: 1 }}>
          <TextField label="الشارع" icon="road-variant" value={info.street} onChangeText={(street) => setInfo({ street })} maxLength={150} editable={!locked} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="ورقة Excel" icon="table" value={info.excelSheetName} onChangeText={(excelSheetName) => setInfo({ excelSheetName })} maxLength={150} editable={!locked} />
        </View>
      </View>
      {locked ? (
        <AppText variant="caption" color="textMuted">
          تتغير البيانات بعد إنهاء الجلسة.
        </AppText>
      ) : null}
    </CollapsibleCard>
  );
}

/** Ready or running, the GPS, and what is filled in, in one line that scrolls sideways. */
export function LiveStrip({ running, gps }: { running: boolean; gps: GpsState }) {
  const { colors, radius, spacing } = useTheme();
  const info = useLiveForm((s) => s.info);
  const chips = [
    ['المسجل', info.recorderName.trim()],
    ['الحي', info.district.trim()],
    ['الشارع', info.street.trim()],
  ].filter(([, value]) => value);
  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${colors.primary}40`,
        backgroundColor: colors.primarySoft,
      }}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
        {running ? <Badge text="جارٍ التشييك" tone="danger" icon="circle-medium" /> : <Badge text="جاهز للتشييك" tone="primary" icon="circle-medium" />}
        {gps === 'ready' ? <Badge text="الموقع: مفعّل" tone="primary" icon="map-marker" /> : gps === 'checking' ? null : <Badge text="GPS مغلق" tone="danger" icon="map-marker-off" />}
        {chips.map(([label, value]) => (
          <View
            key={label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xxs,
              borderRadius: radius.sm - 2,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            }}
          >
            <Icon name="check" size={14} color="primary" />
            <AppText variant="caption" weight="semibold">{`${label}: ${value}`}</AppText>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const GPS_MESSAGES: Record<Exclude<GpsState, 'ready' | 'checking'>, string> = {
  servicesOff: 'خدمة الموقع (GPS) متوقفة على هاتفك. شغّلها لبدء التشييك.',
  noPermission: 'يحتاج التشييك المباشر إذن الموقع.',
  blocked: 'إذن الموقع مرفوض. اسمح به من إعدادات التطبيق.',
};

export function LiveGpsBanner({ gps }: { gps: { state: GpsState; fix: () => Promise<void> } }) {
  const { colors, radius, spacing } = useTheme();
  if (gps.state === 'ready' || gps.state === 'checking') return null;
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${colors.danger}55`,
        backgroundColor: colors.dangerSoft,
      }}
    >
      <Icon name="map-marker-off" color="danger" />
      <AppText variant="label" weight="bold" color="danger" style={{ flex: 1 }}>
        {GPS_MESSAGES[gps.state]}
      </AppText>
      <Button label="تشغيل" size="sm" variant="danger" onPress={() => void gps.fix()} />
    </View>
  );
}

/** The bank lists the plates are checked against, and which one counts now. */
export function CheckFilesCard({ activeFile, missing }: { activeFile: string | null; missing: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="ملفات التشييك"
      onPress={() => {
        tick.selection();
        router.push('/check-files');
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Card>
        <SectionHeader
          plain
          title="ملفات التشييك"
          subtitle={activeFile ? `المرجع النشط: ${activeFile}` : 'قوائم البنوك للوحات المطلوبة'}
          icon="folder-account"
          trailing={
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {activeFile ? <Badge text="معتمد" tone="primary" /> : missing ? <Badge text="غير محدد" tone="warning" /> : null}
              <Icon name="chevron-left" size={24} color="textMuted" />
            </View>
          }
        />
      </Card>
    </Pressable>
  );
}
