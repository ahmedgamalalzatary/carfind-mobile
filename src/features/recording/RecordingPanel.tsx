// Field recording (contract 6): fill the session info, record up to 5 minutes while driving, then
// upload ("تفريغ") in the background and start the next one. Recordings wait on the phone until
// uploaded.
import * as DocumentPicker from 'expo-document-picker';
import { useAudioRecorder } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText, Banner, Button, Card, RoundButton, SectionHeader, TextField, useToast } from '@/components/ui';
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

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: 'center',
        paddingVertical: spacing.sm,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
      }}
    >
      <AppText variant="label" weight={selected ? 'bold' : 'semibold'} color={selected ? 'primary' : 'textMuted'}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function RecordingPanel({ deps, uploads = recordingUploads }: { deps?: RecorderDeps; uploads?: RecordingUploads }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const controller = useRecordingController(deps);
  const { status, elapsedMs, points, accuracy, notice, savedId } = useRecorderStore();
  const saved = usePendingRecordings((s) => s.items.find((i) => i.id === savedId) ?? null);
  const gps = useGpsReady();
  const [info, setInfo] = useState<RecordingInfo>({ recorderName: '', district: '', street: '', excelSheetName: '' });
  const [mode, setMode] = useState<TrackingMode>('Auto');
  const [interval, setIntervalSeconds] = useState(DEFAULT_INTERVAL_SECONDS);
  const [problem, setProblem] = useState<string | null>(null);

  const idle = status === 'idle';
  const active = status === 'recording' || status === 'paused';
  const setup = (): RecordingSetup => ({ info, trackingMode: mode, trackingIntervalSeconds: interval });
  const set = (key: keyof RecordingInfo) => (value: string) => setInfo((i) => ({ ...i, [key]: value }));

  const checkInfo = () => {
    const issue = recordingInfoProblem(info);
    setProblem(issue);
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

      <Card>
        <SectionHeader title="التسجيل الميداني" icon="microphone-outline" tone="primary" />
        {notice ? <Banner tone={notice.tone} message={notice.text} /> : null}
        {problem ? <Banner tone="danger" message={problem} /> : null}

        {saved && idle ? (
          <View style={{ gap: spacing.sm }}>
            <AppText weight="bold">{`تسجيل «${saved.info.street}» محفوظ على الهاتف (${formatDuration((saved.durationMs ?? 0) / 1000)})`}</AppText>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label="تفريغ" onPress={() => upload(saved.id)} style={{ flex: 1 }} />
              <Button label="حذف" variant="danger" onPress={() => discard(saved.id)} style={{ flex: 1 }} />
            </View>
          </View>
        ) : null}

        {idle ? (
          <>
            {gps.state !== 'ready' && gps.state !== 'checking' ? (
              <Banner tone="warning" message={GPS_MESSAGES[gps.state]} action={{ label: 'تشغيل', onPress: () => void gps.fix() }} />
            ) : null}
            <TextField label="اسم المسجل *" value={info.recorderName} onChangeText={set('recorderName')} maxLength={200} />
            <TextField label="الحي *" value={info.district} onChangeText={set('district')} maxLength={150} />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField label="الشارع الحالي *" value={info.street} onChangeText={set('street')} maxLength={150} />
              </View>
              {info.street ? <Button label="مسح الشارع" size="sm" variant="ghost" onPress={() => set('street')('')} /> : null}
            </View>
            <TextField
              label="اسم ورقة Excel (اختياري)"
              value={info.excelSheetName}
              onChangeText={set('excelSheetName')}
              placeholder={DEFAULT_SHEET_NAME}
              maxLength={150}
            />

            <SectionHeader title="تتبع الموقع" icon="crosshairs-gps" tone="teal" />
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Choice label="تلقائي" selected={mode === 'Auto'} onPress={() => setMode('Auto')} />
              <Choice label="يدوي (تثبيت نقطة)" selected={mode === 'Manual'} onPress={() => setMode('Manual')} />
            </View>
            {mode === 'Auto' ? (
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
                {INTERVALS.map((s) => (
                  <Choice key={s} label={`كل ${s} ث`} selected={interval === s} onPress={() => setIntervalSeconds(s)} />
                ))}
              </View>
            ) : null}

            <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
              <RoundButton
                label={gps.state === 'ready' ? 'بدء التسجيل' : GPS_LOCKED}
                icon="record-circle-outline"
                onPress={() => void start()}
                disabled={gps.state !== 'ready'}
              />
            </View>
            <Button label="تفريغ ملف صوتي موجود" variant="secondary" onPress={() => void pickFile()} fullWidth />
          </>
        ) : (
          <>
            <AppText variant="display" weight="heavy" align="center" accessibilityLabel="مدة التسجيل" style={{ writingDirection: 'ltr' }}>
              {`${formatDuration(elapsedMs / 1000)} / ${formatDuration(MAX_RECORDING_MS / 1000)}`}
            </AppText>
            <AppText weight="bold">
              {status === 'starting'
                ? 'جارٍ بدء التسجيل…'
                : status === 'paused'
                  ? 'التسجيل متوقف مؤقتاً'
                  : status === 'stopping'
                    ? 'جارٍ حفظ التسجيل…'
                    : `يسجّل الآن — ${info.street}`}
            </AppText>
            {remaining <= 60_000 && status === 'recording' ? (
              <AppText color="warning">{`متبقٍ ${formatDuration(remaining / 1000)}`}</AppText>
            ) : null}
            <AppText color="textMuted">{`نقاط الموقع: ${formatNumber(points)}`}</AppText>
            {weak ? <AppText color="warning">إشارة الموقع ضعيفة (دقة أسوأ من 25 م).</AppText> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {status === 'recording' ? (
                <Button label="إيقاف مؤقت" variant="secondary" onPress={() => controller.pause()} style={{ flex: 1 }} />
              ) : null}
              {status === 'paused' ? (
                <Button
                  label="استئناف"
                  variant="secondary"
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
                <Button label="تثبيت نقطة" variant="secondary" onPress={() => void controller.pin()} style={{ flex: 1 }} />
              ) : null}
            </View>
            <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
              <RoundButton
                label="إيقاف وحفظ"
                icon="stop"
                tone="danger"
                onPress={() => void controller.stop()}
                loading={status === 'stopping'}
                disabled={!active}
                size={96}
              />
            </View>
          </>
        )}
        <Button label="التسجيلات السابقة" variant="ghost" onPress={() => router.push('/recordings')} />
      </Card>

      {active ? <RecordingManualCheck info={info} onWanted={() => controller.pause()} /> : null}
    </View>
  );
}

/** Recordings saved but not uploaded yet (contract 6), with "تفريغ الكل". */
function PendingRecordings({ uploads, hide }: { uploads: RecordingUploads; hide: string | null }) {
  const { spacing } = useTheme();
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
          <AppText weight="bold">{item.info.street}</AppText>
          <AppText color="textMuted">
            {item.state === 'uploading'
              ? 'جارٍ التفريغ…'
              : item.durationMs !== null
                ? `محفوظ على الهاتف • ${formatDuration(item.durationMs / 1000)}`
                : 'ملف صوتي محفوظ على الهاتف'}
          </AppText>
          {item.state === 'failed' && item.error ? <AppText color="danger">{item.error}</AppText> : null}
          {item.state !== 'uploading' ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label="تفريغ" size="sm" onPress={() => uploads.enqueue(item.id)} />
              <Button
                label="حذف"
                size="sm"
                variant="danger"
                onPress={() => {
                  if (discardPending(item.id)) toast.show('حُذف التسجيل من الهاتف.', 'success');
                }}
              />
            </View>
          ) : null}
        </Card>
      ))}
    </View>
  );
}
