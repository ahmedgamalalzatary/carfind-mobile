// Field recording (contract 6): fill the session info, record up to 5 minutes while driving, then
// upload ("تفريغ") in the background and start the next one. Recordings wait on the phone until
// uploaded.
import * as DocumentPicker from 'expo-document-picker';
import { useAudioRecorder } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ActionBar, AppText, Badge, Banner, Button, Card, Choices, CollapsibleCard, IconButton, RoundButton, SectionHeader, SelectRow, TextField, useToast } from '@/components/ui';
import { useGpsReady, type GpsState } from '@/features/live/hooks';
import { alerts } from '@/lib/alerts';
import { formatDuration, formatNumber } from '@/lib/format';
import { Latest } from '@/lib/latest';
import { useTheme } from '@/theme';

import { foregroundService } from '../../../modules/carfind-foreground';
import { audioRecorder, callState, gpsTracker, micPermission, RECORDING_OPTIONS } from './native';
import { addPickedRecording, discardPending, recordingUploads, savePending, usePendingRecordings, type RecordingUploads } from './pending';
import { RecordingManualCheck } from './RecordingManualCheck';
import { RecordingController, type RecorderDeps, type RecordingSetup } from './recorder';
import {
  audioFileProblem,
  DEFAULT_INTERVAL_SECONDS,
  DEFAULT_SHEET_NAME,
  isWeakFix,
  MAX_RECORDING_MS,
  recordingInfoProblem,
  type RecordingInfo,
  type TrackingMode,
} from './rules';
import { useRecorderStore } from './store';

const NOTIFICATION = { title: 'CARFIND: تسجيل ميداني نشط', text: 'التسجيل الميداني يعمل.' };
export const GPS_LOCKED = 'تفعيل الـ GPS لبدء التسجيل';
const INTERVALS = [2, 3, 5, 10];

const GPS_MESSAGES: Record<Exclude<GpsState, 'ready' | 'checking'>, string> = {
  servicesOff: 'خدمة الموقع (GPS) متوقفة. شغّلها لبدء التسجيل.',
  noPermission: 'يحتاج التسجيل إذن الموقع.',
  blocked: 'إذن الموقع مرفوض. اسمح به من إعدادات التطبيق.',
};

/** The controller lives as long as the screen and reads the current native recorder through a holder. */
export function useRecordingController(depsOverride?: RecorderDeps): RecordingController {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const [holder] = useState(() => new Latest(recorder));
  useEffect(() => holder.set(recorder), [holder, recorder]);
  const [controller] = useState(
    () =>
      new RecordingController(
        depsOverride ?? {
          recorder: audioRecorder(() => holder.get()),
          tracker: gpsTracker,
          calls: callState,
          background: { start: () => foregroundService.start(NOTIFICATION.title, NOTIFICATION.text), stop: () => foregroundService.stop() },
          keepAwake: { activate: () => void activateKeepAwakeAsync('recording'), deactivate: () => deactivateKeepAwake('recording') },
          alerts,
          permission: micPermission,
          save: (draft) => savePending(draft),
        },
      ),
  );
  // Leaving the screen (sign-out) stops the recording without losing it.
  useEffect(() => () => controller.dispose(), [controller]);
  return controller;
}

export function RecordingPanel({ deps, uploads = recordingUploads }: { deps?: RecorderDeps; uploads?: RecordingUploads }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const controller = useRecordingController(deps);
  const { status, elapsedMs, points, accuracy, notice, savedId } = useRecorderStore();
  const saved = usePendingRecordings((s) => s.items.find((i) => i.id === savedId) ?? null);
  const gps = useGpsReady();
  const [info, setInfo] = useState<RecordingInfo>({ recorderName: '', district: '', street: '', excelSheetName: '' });
  const [mode, setMode] = useState<TrackingMode>('Auto');
  const [interval, setIntervalSeconds] = useState(DEFAULT_INTERVAL_SECONDS);
  const [problem, setProblem] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);

  const idle = status === 'idle';
  const active = status === 'recording' || status === 'paused';
  const setup = (): RecordingSetup => ({ info, trackingMode: mode, trackingIntervalSeconds: interval });
  const set = (key: keyof RecordingInfo) => (value: string) => setInfo((i) => ({ ...i, [key]: value }));

  const checkInfo = () => {
    const issue = recordingInfoProblem(info);
    setProblem(issue);
    // What is missing may be folded away.
    if (issue) setInfoOpen(true);
    return !issue;
  };

  const start = async () => {
    if (!checkInfo()) return;
    try {
      await controller.start(setup());
    } catch (error) {
      setProblem(error instanceof Error ? error.message : null);
    }
  };

  const upload = (id: string) => {
    uploads.enqueue(id);
    useRecorderStore.getState().set({ savedId: null, notice: null });
    toast.show('بدأ التفريغ في الخلفية. يمكنك بدء تسجيل جديد.', 'info');
  };

  const discard = (id: string) => {
    if (discardPending(id)) {
      useRecorderStore.getState().set({ savedId: null, notice: null });
      toast.show('حُذف التسجيل من الهاتف.', 'success');
    }
  };

  const pickFile = async () => {
    if (!checkInfo()) return;
    const result = await DocumentPicker.getDocumentAsync({ type: ['audio/*'], copyToCacheDirectory: true, multiple: false });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const issue = audioFileProblem(asset.name, asset.size ?? null);
    if (issue) return setProblem(issue);
    try {
      const id = await addPickedRecording({ uri: asset.uri, name: asset.name }, setup());
      uploads.enqueue(id);
      toast.show('بدأ تفريغ الملف في الخلفية.', 'info');
    } catch {
      setProblem('تعذّر قراءة الملف الصوتي.');
    }
  };

  const weak = active && points > 0 && isWeakFix(accuracy);
  const remaining = Math.max(0, MAX_RECORDING_MS - elapsedMs);

  return (
    <View style={{ gap: spacing.md }}>
      <PendingRecordings uploads={uploads} hide={savedId} />

      {notice ? <Banner tone={notice.tone} message={notice.text} /> : null}

      {saved && idle ? (
        <Card tone="success">
          <SectionHeader
            title={`تسجيل «${saved.info.street}» محفوظ على الهاتف (${formatDuration((saved.durationMs ?? 0) / 1000)})`}
            subtitle="فرّغه الآن لتظهر لوحاته، أو احذفه."
            icon="check-decagram-outline"
            tone="success"
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="تفريغ" icon="cloud-upload-outline" onPress={() => upload(saved.id)} style={{ flex: 2 }} />
            <Button label="حذف" variant="danger" onPress={() => discard(saved.id)} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : null}

      {idle ? (
        <>
          {gps.state !== 'ready' && gps.state !== 'checking' ? (
            <Banner tone="warning" message={GPS_MESSAGES[gps.state]} action={{ label: 'تشغيل', onPress: () => void gps.fix() }} />
          ) : null}

          <CollapsibleCard title="بيانات التسجيل الأساسية" icon="tune-variant" open={infoOpen} onToggle={() => setInfoOpen((v) => !v)}>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField label="اسم المسجل *" value={info.recorderName} onChangeText={set('recorderName')} maxLength={200} />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="الحي *" value={info.district} onChangeText={set('district')} maxLength={150} />
              </View>
            </View>
            <TextField
              label="اسم ورقة Excel (اختياري)"
              icon="table"
              value={info.excelSheetName}
              onChangeText={set('excelSheetName')}
              placeholder={DEFAULT_SHEET_NAME}
              maxLength={150}
            />
          </CollapsibleCard>

          <ReadyStrip info={info} gps={gps.state} />

          <Card>
            <SectionHeader
              title="الشارع الميداني الحالي"
              subtitle="يُسجَّل مع الجلسة ويُربط بمواقع اللوحات"
              icon="road-variant"
              trailing={<Badge text="إلزامي" tone="warning" />}
            />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField label="الشارع الحالي *" value={info.street} onChangeText={set('street')} maxLength={150} />
              </View>
              {info.street ? (
                <View style={{ paddingBottom: spacing.xs + 2 }}>
                  <IconButton icon="close" label="مسح الشارع" tone="danger" onPress={() => set('street')('')} />
                </View>
              ) : null}
            </View>
          </Card>

          <Card>
            <SectionHeader
              title="تتبع الموقع (GPS)"
              subtitle={mode === 'Auto' ? `تُلتقط نقطة تلقائياً كل ${interval} ث أثناء التسجيل` : 'تثبّت النقاط بنفسك أثناء التسجيل'}
              icon="map-marker-radius-outline"
              tone="teal"
            />
            <Choices<TrackingMode>
              role="radio"
              options={[
                ['Auto', 'تلقائي'],
                ['Manual', 'يدوي (تثبيت نقطة)'],
              ]}
              value={mode}
              onChange={setMode}
            />
            {mode === 'Auto' ? <Choices role="radio" options={INTERVALS.map((s) => [s, `كل ${s} ث`] as const)} value={interval} onChange={setIntervalSeconds} /> : null}
          </Card>

          <Card>
            <SectionHeader title="التسجيل الصوتي" subtitle="الحد الأقصى 5 دقائق" icon="microphone" />
            {problem ? <Banner tone="danger" message={problem} /> : null}
            <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
              <RoundButton label={gps.state === 'ready' ? 'بدء التسجيل' : GPS_LOCKED} icon="record" onPress={() => void start()} disabled={gps.state !== 'ready'} />
            </View>
            <Button label="تفريغ ملف صوتي موجود" icon="file-music-outline" variant="secondary" onPress={() => void pickFile()} fullWidth />
          </Card>
        </>
      ) : (
        <Card tone={status === 'paused' ? 'warning' : 'danger'}>
          <SectionHeader
            title={
              status === 'starting'
                ? 'جارٍ بدء التسجيل…'
                : status === 'paused'
                  ? 'التسجيل متوقف مؤقتاً'
                  : status === 'stopping'
                    ? 'جارٍ حفظ التسجيل…'
                    : `يسجّل الآن — ${info.street}`
            }
            icon={status === 'paused' ? 'pause-circle-outline' : 'record-circle-outline'}
            tone={status === 'paused' ? 'warning' : 'danger'}
          />
          {problem ? <Banner tone="danger" message={problem} /> : null}
          <AppText variant="display" weight="heavy" align="center" accessibilityLabel="مدة التسجيل" style={{ writingDirection: 'ltr' }}>
            {`${formatDuration(elapsedMs / 1000)} / ${formatDuration(MAX_RECORDING_MS / 1000)}`}
          </AppText>
          <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised, overflow: 'hidden' }}>
            <View
              style={{
                height: '100%',
                width: `${Math.min(100, (elapsedMs / MAX_RECORDING_MS) * 100)}%`,
                backgroundColor: remaining <= 60_000 ? colors.warning : colors.danger,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs }}>
            <Badge text={`نقاط الموقع: ${formatNumber(points)}`} tone="teal" icon="map-marker-outline" />
            {remaining <= 60_000 && status === 'recording' ? <Badge text={`متبقٍ ${formatDuration(remaining / 1000)}`} tone="warning" icon="timer-sand" /> : null}
            {weak ? <Badge text="إشارة الموقع ضعيفة (دقة أسوأ من 25 م)." tone="warning" icon="crosshairs-question" /> : null}
          </View>
          <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
            <RoundButton label="إيقاف وحفظ" icon="stop" tone="danger" onPress={() => void controller.stop()} loading={status === 'stopping'} disabled={!active} size={96} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {status === 'recording' ? <Button label="إيقاف مؤقت" icon="pause" variant="secondary" onPress={() => controller.pause()} style={{ flex: 1 }} /> : null}
            {status === 'paused' ? (
              <Button
                label="استئناف"
                icon="play"
                onPress={() => {
                  try {
                    controller.resume();
                  } catch {
                    setProblem('تعذّر استئناف التسجيل.');
                  }
                }}
                style={{ flex: 1 }}
              />
            ) : null}
            {mode === 'Manual' && active ? (
              <Button label="تثبيت نقطة" icon="map-marker-plus-outline" variant="secondary" onPress={() => void controller.pin()} style={{ flex: 1 }} />
            ) : null}
          </View>
        </Card>
      )}

      <SelectRow
        role="button"
        label="التسجيلات السابقة"
        subtitle="التسجيلات واللوحات المفرّغة والأرشيف"
        icon="playlist-music-outline"
        selected={false}
        onPress={() => router.push('/recordings')}
      />

      {active ? <RecordingManualCheck info={info} onWanted={() => controller.pause()} /> : null}
    </View>
  );
}

/** What is filled in so far, at a glance: green once the recording can start. */
function ReadyStrip({ info, gps }: { info: RecordingInfo; gps: GpsState }) {
  const { colors, radius, spacing } = useTheme();
  const filled = !recordingInfoProblem(info);
  const ready = gps === 'ready' && filled;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.xs,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: ready ? `${colors.success}55` : colors.border,
        backgroundColor: ready ? colors.successSoft : colors.surface,
      }}
    >
      {filled ? (
        ready ? <Badge text="جاهز للتسجيل" tone="success" icon="check-circle" /> : null
      ) : (
        <Badge text="أكمل البيانات" tone="warning" icon="progress-pencil" />
      )}
      {gps === 'checking' ? (
        <Badge text="جارٍ فحص GPS" icon="crosshairs" />
      ) : (
        <Badge text={gps === 'ready' ? 'GPS نشط' : 'GPS غير متاح'} tone={gps === 'ready' ? 'success' : 'danger'} icon="map-marker" />
      )}
      {info.recorderName.trim() ? <Badge text={`المسجل: ${info.recorderName.trim()}`} icon="account-outline" /> : null}
      {info.district.trim() ? <Badge text={`الحي: ${info.district.trim()}`} icon="home-city-outline" /> : null}
    </View>
  );
}

/** Recordings saved but not uploaded yet (contract 6), with "تفريغ الكل". */
function PendingRecordings({ uploads, hide }: { uploads: RecordingUploads; hide: string | null }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const items = usePendingRecordings((s) => s.items).filter((i) => i.id !== hide);
  if (!items.length) return null;
  const waiting = items.filter((i) => i.state !== 'uploading');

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
                {
                  label: 'حذف',
                  icon: 'trash-can-outline',
                  tone: 'danger',
                  onPress: () => {
                    if (discardPending(item.id)) toast.show('حُذف التسجيل من الهاتف.', 'success');
                  },
                },
              ]}
            />
          ) : null}
        </Card>
      ))}
    </View>
  );
}
