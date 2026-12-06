// Live check (contract 5): speak plates while driving; each comes back wanted or clean within
// seconds. Locked until the GPS is on and a check file is active.
import { useAudioStream } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AppText, Badge, Banner, Button, Card, RoundButton, SectionHeader, TextField, useToast } from '@/components/ui';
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
      <Card>
        <SectionHeader
          title="التشييك المباشر"
          icon="access-point"
          tone="primary"
          trailing={
            running ? (
              <Badge
                text={`${network.type} • ${network.label}${network.ms !== null ? ` (${network.ms} م.ث)` : ''}`}
                tone={network.level === 'excellent' ? 'success' : network.level === 'ok' ? 'default' : 'danger'}
                icon="signal"
              />
            ) : null
          }
        />

        {reference ? <AppText color="textMuted">{`المرجع النشط: ${reference.fileName}`}</AppText> : null}
        {noReference && idle ? <Banner tone="warning" message="لا يوجد ملف تشييك نشط. فعّل ملفاً من «ملفات التشييك» أولاً." /> : null}
        {idle && gps.state !== 'ready' && gps.state !== 'checking' ? (
          <Banner tone="warning" message={GPS_MESSAGES[gps.state]} action={{ label: 'تشغيل', onPress: () => void gps.fix() }} />
        ) : null}
        {notice ? <Banner tone={notice.tone === 'info' ? 'info' : notice.tone} message={notice.text} /> : null}
        {problem ? <Banner tone="danger" message={problem} /> : null}

        {idle ? (
          <>
            <Button
              label={more ? 'إخفاء بيانات الجلسة' : 'بيانات الجلسة (اختياري)'}
              variant="ghost"
              size="sm"
              onPress={() => setMore((v) => !v)}
            />
            {more ? (
              <View style={{ gap: spacing.sm }}>
                <TextField label="اسم المسجل" value={info.recorderName} onChangeText={set('recorderName')} maxLength={200} />
                <TextField label="الحي" value={info.district} onChangeText={set('district')} maxLength={150} />
                <TextField label="الشارع" value={info.street} onChangeText={set('street')} maxLength={150} />
                <TextField label="اسم ورقة Excel" value={info.excelSheetName} onChangeText={set('excelSheetName')} />
              </View>
            ) : null}
            <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
              <RoundButton
                label={gps.state === 'ready' ? 'بدء التشييك المباشر' : GPS_LOCKED}
                icon="microphone"
                onPress={() => void start()}
                disabled={gps.state !== 'ready' || noReference}
              />
            </View>
          </>
        ) : (
          <>
            <AppText weight="bold">
              {status === 'connecting'
                ? 'جارٍ بدء الجلسة…'
                : status === 'reconnecting'
                  ? 'جارٍ إعادة الاتصال…'
                  : status === 'stopping'
                    ? 'ننتظر آخر اللوحات…'
                    : `يستمع الآن${current ? ` — ${current.displayName}` : ''}`}
            </AppText>
            {status === 'running' ? <AppText color="textMuted">{LISTEN_HINT}</AppText> : null}
            {running && network.level === 'weak' ? <AppText color="warning">{WEAK_NETWORK_HINT}</AppText> : null}
            <Button label="إنهاء" variant="danger" onPress={() => void stop()} loading={status === 'stopping'} disabled={status === 'connecting'} fullWidth />
          </>
        )}
      </Card>

      <LivePlates />
    </View>
  );
}
