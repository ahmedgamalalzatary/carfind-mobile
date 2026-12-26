// The upper half of the recording page (contract 6): the details, GPS tracking, the recorder, the current
// street and typed plates. Record up to 5 minutes while driving, then upload ("تفريغ") in the background and
// start the next one. Recordings wait on the phone until uploaded.
import * as DocumentPicker from 'expo-document-picker';
import { useAudioRecorder } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useConfirm, useToast } from '@/components/ui';
import { BRAND } from '@/config/brand';
import { useGpsReady } from '@/features/live/hooks';
import { useLiveStore } from '@/features/live/store';
import { alerts } from '@/lib/alerts';
import { formatDuration, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { Latest } from '@/lib/latest';
import { useTheme } from '@/theme';

import { foregroundService } from '../../../modules/carfind-foreground';
import { audioRecorder, callState, gpsTracker, micPermission, RECORDING_OPTIONS } from './native';
import { addPickedRecording, discardPending, savePending, usePendingRecordings, type RecordingUploads } from './pending';
import { RecordingController, type RecorderDeps, type RecordingSetup } from './recorder';
import { GpsCard, InfoCard, ReadyStrip, StreetCard } from './RecordingCards';
import { RecordingConsole } from './RecordingConsole';
import { RecordingManualCheck } from './RecordingManualCheck';
import { audioFileProblem, DEFAULT_INTERVAL_SECONDS, isWeakFix, missingInfo } from './rules';
import { deleteRecordingFile } from './storage';
import { useRecorderStore, useRecordingForm } from './store';

const NOTIFICATION = { title: `${BRAND.nameAr}: تسجيل ميداني نشط`, text: 'التسجيل الميداني يعمل.' };

/** The controller lives as long as the screen and reads the current native recorder through a holder. */
export function useRecordingController(depsOverride?: RecorderDeps): { controller: RecordingController; level?: () => number } {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const [holder] = useState(() => new Latest(recorder));
  useEffect(() => holder.set(recorder), [holder, recorder]);
  const [made] = useState(() => {
    const deps: RecorderDeps = depsOverride ?? {
      recorder: audioRecorder(() => holder.get()),
      tracker: gpsTracker,
      calls: callState,
      background: { start: () => foregroundService.start(NOTIFICATION.title, NOTIFICATION.text), stop: () => foregroundService.stop() },
      keepAwake: { activate: () => void activateKeepAwakeAsync('recording'), deactivate: () => deactivateKeepAwake('recording') },
      alerts,
      permission: micPermission,
      save: (draft) => savePending(draft),
      drop: deleteRecordingFile,
    };
    return { controller: new RecordingController(deps), level: deps.recorder.level };
  });
  // Leaving the screen (sign-out) stops the recording without losing it.
  useEffect(() => () => made.controller.dispose(), [made]);
  return made;
}

type Props = {
  deps?: RecorderDeps;
  uploads: RecordingUploads;
  /** Scrolls the page so this place of the desk is at the top. */
  scrollTo: (y: number) => void;
  /** A typed plate went into the archive. */
  onInserted: () => void;
};

export function RecordingDesk({ deps, uploads, scrollTo, onInserted }: Props) {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const { controller, level } = useRecordingController(deps);
  const { status, elapsedMs, points, accuracy, savedId } = useRecorderStore();
  const saved = usePendingRecordings((s) => s.items.find((i) => i.id === savedId) ?? null);
  const gps = useGpsReady();
  const { info, mode } = useRecordingForm();
  const [problem, setProblem] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  /** The street the running recording started with. */
  const [recordedAs, setRecordedAs] = useState<string | null>(null);
  const streetY = useRef(0);

  const active = status === 'recording' || status === 'paused';
  const setup = (): RecordingSetup => ({ info, trackingMode: mode, trackingIntervalSeconds: DEFAULT_INTERVAL_SECONDS });

  const showMissing = () => {
    setShowErrors(true);
    setInfoOpen(true);
    const onlyStreet = info.recorderName.trim() && info.district.trim();
    scrollTo(onlyStreet ? streetY.current : 0);
  };

  const checkInfo = () => {
    const missing = missingInfo(info);
    if (!missing.length) return true;
    showMissing();
    toast.show(`أكمل أولاً: ${missing.join('، ')}.`, 'warning', 'بيانات مطلوبة');
    return false;
  };

  const start = async () => {
    setProblem(null);
    // Both need the microphone, and the end of one would stop the other in the background.
    if (useLiveStore.getState().status !== 'idle') return setProblem('التشييك المباشر يعمل الآن. أنهِه أولاً ثم ابدأ التسجيل.');
    if (!checkInfo()) return;
    tick.heavy();
    setShowErrors(false);
    setRecordedAs(info.street.trim());
    try {
      await controller.start(setup());
    } catch (error) {
      setProblem(error instanceof Error ? error.message : null);
    }
  };

  const resume = () => {
    setProblem(null);
    try {
      controller.resume();
      tick.light();
    } catch {
      setProblem('تعذّر استئناف التسجيل.');
    }
  };

  const pin = async () => {
    tick.medium();
    if (await controller.pin()) toast.show(`ثُبّتت نقطة الموقع رقم ${formatNumber(useRecorderStore.getState().points)}.`, 'success');
  };

  const letGo = () => useRecorderStore.getState().set({ savedId: null, notice: null });

  /** Paused: the recording is finished and kept on the phone first, so a lost connection loses nothing. */
  const finish = async () => (saved ? saved.id : controller.stop());

  const upload = async () => {
    const id = await finish();
    if (!id) return;
    uploads.enqueue(id);
    letGo();
    toast.show('بدأ التفريغ في الخلفية. يمكنك بدء تسجيل جديد.', 'info');
  };

  const keep = async () => {
    if (!(await finish())) return;
    letGo();
    toast.show('حُفظ التسجيل على الهاتف. تجده في «التسجيلات الصوتية» أسفل الصفحة.', 'success');
  };

  const discard = async () => {
    const length = formatDuration((saved ? (saved.durationMs ?? 0) : elapsedMs) / 1000);
    const yes = await confirm({
      title: 'حذف التسجيل الصوتي',
      itemName: `التسجيل ${saved ? 'المنتهي' : 'الحالي'} (${length})`,
      message: 'يُحذف هذا التسجيل الصوتي بالكامل دون تفريغ. لا يمكن التراجع.',
      destructive: true,
    });
    if (!yes) return;
    if (saved) {
      if (!discardPending(saved.id)) return;
      letGo();
    } else {
      await controller.discard();
    }
    toast.show('حُذف التسجيل.', 'success');
  };

  const pickFile = async () => {
    setProblem(null);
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

  const onWanted = useCallback(() => controller.pause(), [controller]);

  return (
    <View style={{ gap: spacing.md }}>
      <InfoCard open={infoOpen} onToggle={() => setInfoOpen((v) => !v)} showErrors={showErrors} locked={status !== 'idle'} />
      <ReadyStrip info={info} status={status} />
      <GpsCard points={points} active={status !== 'idle'} weak={active && points > 0 && isWeakFix(accuracy)} />
      <RecordingConsole
        mode={mode}
        gps={gps}
        saved={saved}
        problem={problem}
        level={level}
        onStart={() => void start()}
        onPause={() => controller.pause()}
        onResume={resume}
        onPin={() => void pin()}
        onDiscard={() => void discard()}
        onUpload={() => void upload()}
        onKeep={() => void keep()}
        onPickFile={() => void pickFile()}
      />
      <View onLayout={({ nativeEvent }) => (streetY.current = nativeEvent.layout.y)}>
        <StreetCard showErrors={showErrors} recordedAs={active ? recordedAs : null} />
      </View>
      <RecordingManualCheck info={info} gps={gps} onWanted={onWanted} onFill={showMissing} onInserted={onInserted} />
    </View>
  );
}
