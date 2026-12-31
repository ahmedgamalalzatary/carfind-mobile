// The live check page (contract 5), laid out as in the first app: speak plates while driving; each comes back
// wanted or clean within seconds. The voice panel floats over the foot of the page; a wanted plate opens its
// popup over whatever is on the screen. Locked until the GPS is on and a check file is active.
import { useQueryClient } from '@tanstack/react-query';
import { useAudioStream } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { afterPopup, AvoidKeyboard, Button, ThemedRefreshControl, useToast } from '@/components/ui';
import { BRAND } from '@/config/brand';
import { CheckResultSheet } from '@/features/checks/CheckResultSheet';
import { ConvertSheet } from '@/features/checks/ConvertSheet';
import { EditRowSheet } from '@/features/checks/EditRowSheet';
import { ManualCheckCard } from '@/features/checks/ManualCheckCard';
import { refreshChecks, useCheckTotals } from '@/features/checks/queries';
import { useCheckFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { isRecordingActive } from '@/lib/alerts';
import { tick } from '@/lib/haptics';
import { useKeyboardShown } from '@/lib/keyboard';
import { Latest } from '@/lib/latest';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { foregroundService, isInCall } from '../../../modules/carfind-foreground';
import { useGpsReady, useNetworkQuality } from './hooks';
import { CheckFilesCard, LiveGpsBanner, LiveInfoCard, LiveStrip, LiveTopBar, NetworkPopup } from './LiveCards';
import { LiveDock } from './LiveDock';
import { LivePlates } from './LivePlates';
import { createLiveHub, gpsSource, micSource } from './native';
import { liveDiagnostics, uploadPendingLogs } from './phoneLog';
import { countPlates, sessionInfoProblem, type LiveRow } from './rules';
import { LiveSession, type LiveDeps } from './session';
import { useLiveForm, useLiveStore } from './store';

const NOTIFICATION = { title: `${BRAND.nameAr}: تشييك لحظي نشط`, text: 'التشييك المباشر يعمل ويستمع للوحات.' };

const microphoneBusy = () =>
  isInCall() ? 'لا يمكن بدء التشييك أثناء مكالمة.' : isRecordingActive() ? 'يوجد تسجيل ميداني يعمل الآن. أنهِه أولاً ثم ابدأ التشييك.' : null;

type Listener = { current: ((data: ArrayBuffer, rate: number, channels: number) => void) | null };

/**
 * The session lives as long as the screen: created once (a new instance would lose the running
 * one). It reads the current native stream through a holder. Tests pass their own dependencies.
 */
export function useLiveSession(depsOverride?: LiveDeps): LiveSession {
  // Plain holders the native callbacks read; created once, never part of rendering.
  const [listener] = useState<Listener>(() => ({ current: null }));
  const { stream } = useAudioStream({
    sampleRate: 16_000,
    channels: 1,
    encoding: 'int16',
    onBuffer: (buffer) => listener.current?.(buffer.data, buffer.sampleRate, buffer.channels),
  });
  const [holder] = useState(() => new Latest(stream));
  useEffect(() => holder.set(stream), [holder, stream]);

  const [session] = useState(
    () =>
      new LiveSession(
        depsOverride ?? {
          createHub: createLiveHub,
          audio: micSource(() => holder.get(), listener),
          location: gpsSource,
          background: { start: () => foregroundService.start(NOTIFICATION.title, NOTIFICATION.text), stop: () => foregroundService.stop() },
          keepAwake: { activate: () => activateKeepAwakeAsync('live-check'), deactivate: () => deactivateKeepAwake('live-check') },
          busy: microphoneBusy,
          diagnostics: liveDiagnostics(),
        },
      ),
  );
  // Leaving the screen (sign-out) ends the session: nothing it holds may outlive its owner.
  useEffect(() => () => void session.stop(), [session]);
  return session;
}

type Sheet = { kind: 'network' } | { kind: 'convert' } | { kind: 'edit' | 'details'; row: LiveRow };
type Section = 'info' | 'manual' | 'files';

/** `focused`: the page is the one on the screen (the network is measured only then, or while listening). */
export function LiveCheckPanel({ deps, focused = true }: { deps?: LiveDeps; focused?: boolean }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const session = useLiveSession(deps);
  const status = useLiveStore((s) => s.status);
  const plates = useLiveStore((s) => s.plates);
  const wanted = useLiveStore((s) => s.wanted);
  const info = useLiveForm((s) => s.info);
  const userId = useSession((s) => s.session?.user.id);
  const gps = useGpsReady();
  const checkFiles = useCheckFiles();
  const totals = useCheckTotals();
  const network = useNetworkQuality(focused || status !== 'idle');
  const keyboardShown = useKeyboardShown();
  const [open, setOpen] = useState<Section | null>(null);
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [alarmShown, setAlarmShown] = useState(false);
  const [dockHeight, setDockHeight] = useState(0);
  const [pulling, setPulling] = useState(false);
  const page = useRef<ScrollViewInstance>(null);
  const tableY = useRef(0);
  const filesY = useRef(0);

  const reference = checkFiles.data ? activeCheckFile(checkFiles.data) : null;
  const noReference = checkFiles.isSuccess && !reference;
  const idle = status === 'idle';
  const counts = countPlates(totals.data?.sessions ?? [], totals.data?.askedAt ?? null, plates);
  const found = alarmShown ? wanted.at(-1) : undefined;
  // iOS shows one popup at a time, and the files card may have one of its own open.
  const filesInTheWay = open === 'files' && Platform.OS === 'ios';
  const sheetOpen = sheet !== null || filesInTheWay;

  useEffect(() => {
    if (userId) useLiveStore.getState().belongTo(userId);
  }, [userId]);

  useEffect(
    () =>
      useLiveStore.subscribe((now, before) => {
        if (now.wanted.length > before.wanted.length) {
          // A found car comes before anything else that is open.
          Keyboard.dismiss();
          setSheet(null);
          if (filesInTheWay) setOpen(null);
          if (sheetOpen) afterPopup(() => setAlarmShown(true));
          else setAlarmShown(true);
        }
        if (before.status === 'connecting' && now.status === 'running') {
          Keyboard.dismiss();
          setOpen(null);
          // Once the closed cards have given their room back.
          setTimeout(() => page.current?.scrollTo({ y: tableY.current - spacing.sm, animated: true }), 100);
        }
        if (before.status !== 'idle' && now.status === 'idle') void refreshChecks(queryClient);
      }),
    [filesInTheWay, queryClient, sheetOpen, spacing.sm],
  );

  const start = async () => {
    const { setNotice } = useLiveStore.getState();
    const issue = sessionInfoProblem(info);
    if (issue) return setNotice({ tone: 'danger', text: issue });
    try {
      await session.start(info);
    } catch (error) {
      if (error instanceof Error) setNotice({ tone: 'danger', text: error.message });
    }
  };

  const stop = async () => {
    await session.stop();
    toast.show('انتهت الجلسة. اللوحات محفوظة في سجل التشييك.', 'success');
  };

  const [sendingLog, setSendingLog] = useState(false);
  const sendLog = async () => {
    setSendingLog(true);
    try {
      const { sent, failed } = await uploadPendingLogs(true);
      if (failed) toast.show('تعذّر إرسال سجل التشخيص. تأكد من الاتصال وحاول مرة أخرى.', 'error');
      else if (sent) toast.show('تم إرسال سجل التشخيص.', 'success');
      else toast.show('لا يوجد سجل تشخيص للإرسال بعد.', 'info');
    } finally {
      setSendingLog(false);
    }
  };

  const pull = () => {
    setPulling(true);
    void Promise.all([refreshChecks(queryClient), checkFiles.refetch()]).finally(() => setPulling(false));
  };

  const closeAlarm = () => {
    if (!found) return;
    if (wanted.length === 1) setAlarmShown(false);
    useLiveStore.getState().seen(found.id);
  };

  const toggle = (section: Section) => () => setOpen((current) => (current === section ? null : section));
  const close = () => setSheet(null);
  const openFiles = () => {
    setOpen('files');
    setTimeout(() => page.current?.scrollTo({ y: filesY.current - spacing.sm, animated: true }), 100);
  };
  const showNetwork = () => setSheet({ kind: 'network' });
  const details = sheet?.kind === 'details' ? sheet.row : null;

  return (
    <AvoidKeyboard>
      <ScrollView
        ref={page}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={pulling} onRefresh={pull} />}
        contentContainerStyle={{ gap: spacing.md, padding: spacing.lg, paddingBottom: dockHeight + spacing.xl }}
      >
        <LiveTopBar counts={counts} network={network} onNetwork={showNetwork} onSearch={setSearch} />
        <LiveInfoCard open={open === 'info'} onToggle={toggle('info')} locked={!idle} />
        <LiveStrip running={!idle} gps={gps.state} />
        <LiveGpsBanner gps={gps} />
        <ManualCheckCard open={open === 'manual'} onToggle={toggle('manual')} info={info} gps={gps} />
        <View onLayout={({ nativeEvent }) => (filesY.current = nativeEvent.layout.y)}>
          <CheckFilesCard open={open === 'files'} onToggle={toggle('files')} activeFile={reference?.fileName ?? null} missing={noReference} />
        </View>
        <View onLayout={({ nativeEvent }) => (tableY.current = nativeEvent.layout.y)}>
          <LivePlates
            search={search}
            total={counts.total}
            onOpen={(row) => setSheet({ kind: 'details', row })}
            onEdit={(row) => setSheet({ kind: 'edit', row })}
            onConvert={() => setSheet({ kind: 'convert' })}
          />
        </View>
        <Button
          label="سجل التشييك"
          accessibilityHint="كل جلسة ولوحاتها، مع التصدير والحذف"
          icon="history"
          size="sm"
          variant="quiet"
          onPress={() => {
            tick.selection();
            router.push('/check-history');
          }}
        />
        <Button
          label="إرسال سجل التشخيص"
          accessibilityHint="يرسل سجل آخر جلسة تشييك لفريق الدعم لمعرفة سبب أي مشكلة في الميكروفون أو الاتصال"
          icon="file-upload-outline"
          size="sm"
          variant="quiet"
          loading={sendingLog}
          disabled={sendingLog || !idle}
          onPress={() => void sendLog()}
        />
      </ScrollView>

      {keyboardShown ? null : (
        <View
          pointerEvents="box-none"
          onLayout={({ nativeEvent }) => setDockHeight(nativeEvent.layout.height)}
          style={{ position: 'absolute', start: 0, end: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}
        >
          <LiveDock
            gps={gps}
            noReference={noReference}
            network={network}
            level={session.level}
            onStart={() => void start()}
            onStop={() => void stop()}
            onFiles={openFiles}
            onNetwork={showNetwork}
          />
        </View>
      )}

      {found ? (
        <CheckResultSheet outcome={{ plate: found, district: found.district, street: found.street }} waiting={wanted.length - 1} onClose={closeAlarm} />
      ) : (
        <CheckResultSheet outcome={details ? { plate: details, district: details.district, street: details.street, recorderName: details.recorderName } : null} review onClose={close} />
      )}
      {sheet?.kind === 'network' ? <NetworkPopup network={network} onClose={close} /> : null}
      <EditRowSheet row={sheet?.kind === 'edit' ? sheet.row : null} onClose={close} />
      <ConvertSheet visible={sheet?.kind === 'convert'} onClose={close} />
    </AvoidKeyboard>
  );
}
