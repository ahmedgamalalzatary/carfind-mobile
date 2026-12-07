// Live check (contract 5): speak plates while driving; each comes back wanted or clean within
// seconds. Locked until the GPS is on and a check file is active.
import { useAudioStream } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AppText, Badge, Banner, Card, CollapsibleCard, RoundButton, SectionHeader, TextField, useToast } from '@/components/ui';
import { useCheckFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { Latest } from '@/lib/latest';
import { useTheme } from '@/theme';

import { foregroundService } from '../../../modules/carfind-foreground';
import { useGpsReady, useNetworkQuality, type GpsState } from './hooks';
import { LivePlates } from './LivePlates';
import { createLiveHub, gpsSource, micSource } from './native';
import { sessionInfoProblem, WEAK_NETWORK_HINT, type SessionInfo } from './rules';
import { LiveSession, type LiveDeps } from './session';
import { useLiveStore } from './store';

export const GPS_LOCKED = 'تفعيل الـ GPS لبدء التشييك المباشر';
export const LISTEN_HINT = 'انطق اللوحة كاملة بصوت واضح (قل «تعديل» للتصحيح)';
const NOTIFICATION = { title: 'CARFIND: تشييك لحظي نشط', text: 'التشييك المباشر يعمل ويستمع للوحات.' };

const GPS_MESSAGES: Record<Exclude<GpsState, 'ready' | 'checking'>, string> = {
  servicesOff: 'خدمة الموقع (GPS) متوقفة. شغّلها لبدء التشييك المباشر.',
  noPermission: 'يحتاج التشييك المباشر إذن الموقع.',
  blocked: 'إذن الموقع مرفوض. اسمح به من إعدادات التطبيق.',
};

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
        },
      ),
  );
  // Leaving the screen (sign-out) ends the session: nothing it holds may outlive its owner.
  useEffect(() => () => void session.stop(), [session]);
  return session;
}

export function LiveCheckPanel({ deps }: { deps?: LiveDeps }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const session = useLiveSession(deps);
  const status = useLiveStore((s) => s.status);
  const current = useLiveStore((s) => s.session);
  const notice = useLiveStore((s) => s.notice);
  const gps = useGpsReady();
  const checkFiles = useCheckFiles();
  const network = useNetworkQuality(status === 'running' || status === 'reconnecting');
  const [info, setInfo] = useState<SessionInfo>({ recorderName: '', district: '', street: '', excelSheetName: '' });
  const [more, setMore] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const reference = checkFiles.data ? activeCheckFile(checkFiles.data) : null;
  const noReference = checkFiles.isSuccess && !reference;
  const idle = status === 'idle';
  const running = status === 'running' || status === 'reconnecting';

  const start = async () => {
    const issue = sessionInfoProblem(info);
    setProblem(issue);
    if (issue) return;
    try {
      await session.start(info);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : null);
    }
  };

  const stop = async () => {
    await session.stop();
    toast.show('انتهت الجلسة. اللوحات محفوظة في سجل التشييك.', 'success');
  };

  const set = (key: keyof SessionInfo) => (value: string) => setInfo((i) => ({ ...i, [key]: value }));

  return (
    <View style={{ gap: spacing.md }}>
      {noReference && idle ? <Banner tone="warning" message="لا يوجد ملف تشييك نشط. فعّل ملفاً من «ملفات التشييك» أولاً." /> : null}
      {idle && gps.state !== 'ready' && gps.state !== 'checking' ? (
        <Banner tone="warning" message={GPS_MESSAGES[gps.state]} action={{ label: 'تشغيل', onPress: () => void gps.fix() }} />
      ) : null}
      {notice ? <Banner tone={notice.tone} message={notice.text} /> : null}

      <Card tone={running ? 'success' : 'default'}>
        <SectionHeader
          title={
            idle
              ? 'التشييك المباشر'
              : status === 'connecting'
                ? 'جارٍ بدء الجلسة…'
                : status === 'reconnecting'
                  ? 'جارٍ إعادة الاتصال…'
                  : status === 'stopping'
                    ? 'ننتظر آخر اللوحات…'
                    : `يستمع الآن${current ? ` — ${current.displayName}` : ''}`
          }
          subtitle={reference ? `المرجع النشط: ${reference.fileName}` : undefined}
          icon={running ? 'waveform' : 'access-point'}
        />
        {/* What the check needs, at a glance. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {idle && gps.state !== 'checking' ? (
            <Badge text={gps.state === 'ready' ? 'GPS نشط' : 'GPS غير متاح'} tone={gps.state === 'ready' ? 'success' : 'danger'} icon="map-marker" />
          ) : null}
          {idle && gps.state === 'ready' && reference ? <Badge text="جاهز للتشييك" tone="success" icon="check-circle" /> : null}
          {running ? (
            <Badge
              text={`${network.type} • ${network.label}${network.ms !== null ? ` (${network.ms} م.ث)` : ''}`}
              tone={network.level === 'excellent' ? 'success' : network.level === 'ok' ? 'warning' : 'danger'}
              icon="signal"
            />
          ) : null}
        </View>
        {problem ? <Banner tone="danger" message={problem} /> : null}
        {idle ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
            <RoundButton
              label={gps.state === 'ready' ? 'بدء التشييك المباشر' : GPS_LOCKED}
              icon="microphone"
              onPress={() => void start()}
              disabled={gps.state !== 'ready' || noReference}
            />
          </View>
        ) : (
          <>
            {status === 'running' ? (
              <AppText color="textMuted" align="center">
                {LISTEN_HINT}
              </AppText>
            ) : null}
            {running && network.level === 'weak' ? <Banner tone="warning" message={WEAK_NETWORK_HINT} /> : null}
            <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
              <RoundButton label="إنهاء" icon="stop" tone="danger" size={96} onPress={() => void stop()} loading={status === 'stopping'} disabled={status === 'connecting'} />
            </View>
          </>
        )}
      </Card>

      {idle ? (
        <CollapsibleCard
          title="بيانات جلسة التشييك"
          subtitle="اختيارية: تُحفظ مع كل لوحة"
          icon="tune-variant"
          toggleLabel={more ? 'إخفاء بيانات الجلسة' : 'بيانات الجلسة (اختياري)'}
          open={more}
          onToggle={() => setMore((v) => !v)}
        >
          <TextField label="اسم المسجل" icon="account-outline" value={info.recorderName} onChangeText={set('recorderName')} maxLength={200} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <TextField label="الحي" value={info.district} onChangeText={set('district')} maxLength={150} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="الشارع" value={info.street} onChangeText={set('street')} maxLength={150} />
            </View>
          </View>
          <TextField label="اسم ورقة Excel" icon="table" value={info.excelSheetName} onChangeText={set('excelSheetName')} />
        </CollapsibleCard>
      ) : null}

      <LivePlates />
    </View>
  );
}
