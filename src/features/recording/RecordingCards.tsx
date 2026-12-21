// The cards round the recorder, as in the first app: the basic details, the strip that sums them up, the
// GPS tracking, the current street, and the recordings still on the phone.
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Badge, Banner, Card, CollapsibleCard, Icon, SectionHeader, SelectField, TextField, useConfirm, useToast } from '@/components/ui';
import { formatDuration, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { discardPending, usePendingRecordings, type RecordingUploads } from './pending';
import { DEFAULT_INTERVAL_SECONDS, DEFAULT_SHEET_NAME, missingInfo, type RecordingInfo } from './rules';
import { useRecordingForm, type RecorderStatus } from './store';

const required = (value: string, show: boolean, error: string) => (show && !value.trim() ? error : null);

export function InfoCard({ open, onToggle, showErrors, locked }: { open: boolean; onToggle: () => void; showErrors: boolean; locked: boolean }) {
  const { colors, spacing } = useTheme();
  const { info, setInfo } = useRecordingForm();
  const missing = showErrors && (!info.recorderName.trim() || !info.district.trim());
  return (
    <CollapsibleCard
      title="بيانات التسجيل الأساسية"
      icon={missing ? 'alert-circle-outline' : 'tune-variant'}
      tone={missing ? 'danger' : 'primary'}
      badge={missing ? <Badge text="حقول مطلوبة *" tone="danger" /> : null}
      open={open}
      onToggle={() => {
        tick.selection();
        onToggle();
      }}
      style={missing ? { borderColor: colors.danger, borderWidth: 1.5 } : null}
    >
      {missing ? <Banner tone="danger" message="املأ الحقول المميزة بـ (*) لبدء التسجيل الميداني." /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField
            label="اسم المسجل *"
            icon="account-outline"
            value={info.recorderName}
            onChangeText={(recorderName) => setInfo({ recorderName })}
            maxLength={200}
            editable={!locked}
            error={required(info.recorderName, showErrors, 'اسم المسجل إلزامي')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label="الحي *"
            value={info.district}
            onChangeText={(district) => setInfo({ district })}
            maxLength={150}
            editable={!locked}
            error={required(info.district, showErrors, 'الحي إلزامي')}
          />
        </View>
      </View>
      <TextField
        label="اسم ورقة Excel (اختياري)"
        icon="table"
        value={info.excelSheetName}
        onChangeText={(excelSheetName) => setInfo({ excelSheetName })}
        placeholder={DEFAULT_SHEET_NAME}
        maxLength={150}
        editable={!locked}
      />
    </CollapsibleCard>
  );
}

/** What is filled in so far, in one line that scrolls sideways. */
export function ReadyStrip({ info, status }: { info: RecordingInfo; status: RecorderStatus }) {
  const { colors, radius, spacing } = useTheme();
  const missing = missingInfo(info).length > 0;
  const chips: [string, string][] = [
    ['المسجل', info.recorderName.trim()],
    ['الحي', info.district.trim()],
    ['الشارع', info.street.trim()],
  ];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${colors.primary}40`,
        backgroundColor: colors.primarySoft,
      }}
    >
      {status === 'paused' ? (
        <Badge text="موقوف مؤقتاً" tone="warning" />
      ) : status !== 'idle' ? (
        <Badge text="جارٍ التسجيل" tone="danger" />
      ) : missing ? (
        <Badge text="أكمل البيانات" tone="warning" />
      ) : (
        <Badge text="جاهز للتسجيل" tone="primary" />
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
        {chips
          .filter(([, value]) => value)
          .map(([label, value]) => (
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
              <AppText variant="caption" weight="semibold">{`${label}: ${value}`}</AppText>
              <Icon name="check" size={14} color="primary" />
            </View>
          ))}
      </ScrollView>
    </View>
  );
}

export function GpsCard({ points, active, weak }: { points: number; active: boolean; weak: boolean }) {
  const { mode, setMode } = useRecordingForm();
  return (
    <Card>
      <SectionHeader
        title="تتبع الموقع (GPS)"
        icon="map-marker-outline"
        trailing={
          <View accessible accessibilityLabel={`نقاط الموقع: ${formatNumber(points)}`}>
            <Badge text={`${formatNumber(points)} نقطة`} tone={active ? 'info' : 'default'} />
          </View>
        }
      />
      <SelectField
        label="طريقة التقاط النقاط"
        options={[
          { value: 'Auto', label: 'تلقائي (آلي)', hint: 'نقطة كل ثانيتين أثناء التسجيل', icon: 'map-marker-path' },
          { value: 'Manual', label: 'يدوي (زر الدبوس)', hint: 'تثبّت النقاط بنفسك', icon: 'map-marker-plus-outline' },
        ]}
        value={mode}
        onChange={setMode}
        disabled={active}
      />
      <AppText variant="caption" color="textMuted">
        {mode === 'Auto'
          ? DEFAULT_INTERVAL_SECONDS === 2
            ? 'تُلتقط إحداثيات الموقع تلقائياً كل ثانيتين أثناء التسجيل.'
            : `تُلتقط إحداثيات الموقع تلقائياً كل ${DEFAULT_INTERVAL_SECONDS} ثوانٍ أثناء التسجيل.`
          : 'تُلتقط الإحداثيات عند الضغط على زر «دبوس» بجانب زر التسجيل.'}
      </AppText>
      {weak ? <Banner tone="warning" message="إشارة الموقع ضعيفة الآن. يُفضّل الخروج إلى مكان مفتوح." /> : null}
    </Card>
  );
}

/** `recordedAs`: the street the running recording started with; a new one then counts for typed plates only. */
export function StreetCard({ showErrors, recordedAs }: { showErrors: boolean; recordedAs: string | null }) {
  const { colors, spacing } = useTheme();
  const { info, setInfo } = useRecordingForm();
  const missing = showErrors && !info.street.trim();
  const moved = recordedAs !== null && info.street.trim() !== recordedAs;
  return (
    <Card style={missing ? { borderColor: colors.danger, borderWidth: 1.5 } : null}>
      <SectionHeader
        title="الشارع الميداني الحالي"
        subtitle="يُسجَّل مع الجلسة ويُربط بإحداثيات اللوحات"
        icon="road-variant"
        tone={missing ? 'danger' : 'primary'}
        trailing={<Badge text="إلزامي *" tone={missing ? 'danger' : 'primary'} />}
      />
      <View style={{ justifyContent: 'center' }}>
        <TextField
          label="الشارع الحالي *"
          hideLabel
          placeholder="اسم الشارع (مثال: طريق الملك فهد)"
          value={info.street}
          onChangeText={(street) => setInfo({ street })}
          maxLength={150}
          returnKeyType="done"
          error={missing ? 'اكتب اسم الشارع لبدء التسجيل' : null}
          hint={moved ? `يُحفظ التسجيل الجاري باسم «${recordedAs}». الشارع الجديد للوحات التي تُدرجها.` : undefined}
          trailing={
            info.street ? (
              <Pressable accessibilityRole="button" accessibilityLabel="مسح الشارع" hitSlop={spacing.md} onPress={() => setInfo({ street: '' })}>
                <Icon name="close" color="textMuted" />
              </Pressable>
            ) : null
          }
        />
      </View>
    </Card>
  );
}

/** Recordings saved but not uploaded yet (contract 6), with "تفريغ الكل". */
export function PendingRecordings({ uploads, hide }: { uploads: RecordingUploads; hide: string | null }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const items = usePendingRecordings((s) => s.items).filter((i) => i.id !== hide);
  if (!items.length) return null;
  const waiting = items.filter((i) => i.state !== 'uploading');

  const remove = async (id: string, name: string) => {
    if (!(await confirm({ title: 'حذف التسجيل الصوتي', itemName: name, message: 'يُحذف هذا التسجيل من الهاتف دون تفريغ. لا يمكن التراجع.', destructive: true }))) return;
    if (discardPending(id)) toast.show('حُذف التسجيل من الهاتف.', 'success');
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {waiting.length ? (
        <Banner
          tone="warning"
          message={`توجد ملفات معلّقة اضغط لتفريغ الكل (${formatNumber(waiting.length)})`}
          action={{ label: 'تفريغ الكل', onPress: () => uploads.enqueueAll() }}
        />
      ) : null}
      {items.map((item) => (
        <Card key={item.id} accessibilityLabel={`تسجيل معلّق ${item.info.street}`}>
          <SectionHeader
            title={item.info.street}
            subtitle={
              item.state === 'uploading'
                ? 'جارٍ التفريغ…'
                : item.durationMs !== null
                  ? `محفوظ على الهاتف • ${formatDuration(item.durationMs / 1000)}`
                  : 'ملف صوتي محفوظ على الهاتف'
            }
            icon={item.state === 'uploading' ? 'cloud-sync-outline' : 'microphone-message'}
            tone={item.state === 'failed' ? 'danger' : item.state === 'uploading' ? 'info' : 'warning'}
            trailing={item.state === 'uploading' ? <ActivityIndicator color={colors.primary} /> : null}
          />
          {item.state === 'failed' && item.error ? <Banner tone="danger" message={item.error} /> : null}
          {item.state !== 'uploading' ? (
            <ActionBar
              actions={[
                { label: 'تفريغ', icon: 'cloud-upload-outline', onPress: () => uploads.enqueue(item.id) },
                { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', onPress: () => void remove(item.id, item.info.street) },
              ]}
            />
          ) : null}
        </Card>
      ))}
    </View>
  );
}
