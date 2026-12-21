// "التسجيل الصوتي" (contract 6), the first app's recorder card. Ready: the round record button. Recording:
// the same button pauses, over a wave that moves with the voice. Paused: it resumes, with "حذف" and "تفريغ"
// under it. Ended (five minutes, or saved for later): listen, then upload or delete.
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pressable, View } from 'react-native';

import { AppText, Badge, Banner, Button, Card, Icon, RoundButton, Spinner, VoiceWave } from '@/components/ui';
import type { GpsState } from '@/features/live/hooks';
import { formatDuration } from '@/lib/format';
import { useTheme } from '@/theme';

import type { PendingRecording } from './pending';
import { MAX_RECORDING_MS, type TrackingMode } from './rules';
import { useRecorderStore } from './store';

export const GPS_LOCKED = 'تفعيل الـ GPS لبدء التسجيل';

const GPS_MESSAGES: Record<Exclude<GpsState, 'ready' | 'checking'>, string> = {
  servicesOff: 'خدمة الموقع (GPS) متوقفة على هاتفك. شغّلها لبدء التسجيل.',
  noPermission: 'يحتاج التسجيل إذن الموقع.',
  blocked: 'إذن الموقع مرفوض. اسمح به من إعدادات التطبيق.',
};

type Props = {
  mode: TrackingMode;
  gps: { state: GpsState; fix: () => Promise<void> };
  /** The recording just ended, waiting for "تفريغ" or "حذف". */
  saved: PendingRecording | null;
  problem: string | null;
  level?: () => number;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onPin: () => void;
  onDiscard: () => void;
  onUpload: () => void;
  onKeep: () => void;
  onPickFile: () => void;
};

export function RecordingConsole({ mode, gps, saved, problem, level, onStart, onPause, onResume, onPin, onDiscard, onUpload, onKeep, onPickFile }: Props) {
  const { colors, radius, spacing } = useTheme();
  const { status, elapsedMs, notice } = useRecorderStore();
  const idle = status === 'idle';
  const ended = idle && saved !== null;
  const paused = status === 'paused';
  const running = paused || status === 'recording';
  const time = formatDuration(elapsedMs / 1000);
  const edge = ended ? colors.primary : idle ? undefined : colors.danger;

  return (
    <Card style={edge ? { borderColor: edge, borderWidth: 1.5 } : null}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={ended ? 'check-circle' : 'microphone'} color={idle ? 'primary' : 'danger'} />
        <AppText weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
          {ended ? 'التسجيل الصوتي المنتهي' : 'التسجيل الصوتي'}
        </AppText>
        {ended ? (
          <AppText variant="label" weight="bold" color="primary">{`المدة: ${formatDuration((saved.durationMs ?? 0) / 1000)}`}</AppText>
        ) : idle ? (
          <AppText variant="label" color="textMuted">
            الحد الأقصى 5 دقائق
          </AppText>
        ) : (
          <AppText weight="heavy" color="danger" accessibilityLabel="مدة التسجيل" style={{ writingDirection: 'ltr' }}>
            {`${time} / ${formatDuration(MAX_RECORDING_MS / 1000)}`}
          </AppText>
        )}
      </View>

      {notice ? <Banner tone={notice.tone} message={notice.text} /> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}

      {ended ? (
        <>
          <AppText variant="label" color="textMuted" align="center">
            التسجيل محفوظ على الهاتف ولم يُفرّغ بعد.
          </AppText>
          <PreviewPlayer key={saved.id} uri={saved.fileUri} />
          <Actions onDiscard={onDiscard} onUpload={onUpload} uploadLabel="تفريغ التسجيل" />
          <Button label="تفريغه لاحقاً وبدء تسجيل جديد" variant="quiet" size="sm" onPress={onKeep} />
        </>
      ) : idle ? (
        <>
          {gps.state !== 'ready' && gps.state !== 'checking' ? (
            <View
              accessibilityRole="alert"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                padding: spacing.sm + 2,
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
          ) : null}
          <Round>
            {mode === 'Manual' ? <PinButton disabled onPress={onPin} /> : null}
            <RoundButton
              inside
              size={104}
              label="تسجيل"
              accessibilityLabel={gps.state === 'ready' ? 'بدء التسجيل' : GPS_LOCKED}
              icon={gps.state === 'ready' || gps.state === 'checking' ? 'record-circle' : 'map-marker-off'}
              onPress={onStart}
              disabled={gps.state !== 'ready'}
            />
          </Round>
          <Button label="تفريغ ملف صوتي موجود" icon="file-music-outline" variant="ghost" size="sm" onPress={onPickFile} />
        </>
      ) : !running ? (
        <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg }} accessibilityLiveRegion="polite">
          <Spinner icon="microphone" />
          <AppText variant="label" weight="bold">
            {status === 'starting' ? 'جارٍ بدء التسجيل…' : 'جارٍ إنهاء التسجيل…'}
          </AppText>
        </View>
      ) : (
        <>
          {paused ? (
            <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onResume} style={{ alignSelf: 'center' }}>
              <Badge text={`التسجيل موقوف مؤقتاً (${time}) - انقر للمتابعة`} tone="warning" icon="pause-circle" />
            </Pressable>
          ) : null}
          <Round>
            {mode === 'Manual' && !paused ? <PinButton onPress={onPin} /> : null}
            <RoundButton
              inside
              pulse={!paused}
              size={104}
              label={paused ? 'استئناف' : 'إيقاف مؤقت'}
              icon={paused ? 'play-circle' : 'pause-circle'}
              tone={paused ? 'warning' : 'danger'}
              onPress={paused ? onResume : onPause}
            />
          </Round>
          <VoiceWave level={level} paused={paused} tone={paused ? 'warning' : 'danger'} />
          {paused ? (
            <>
              <Actions onDiscard={onDiscard} onUpload={onUpload} uploadLabel="تفريغ" />
              <Button label="حفظ على الهاتف للتفريغ لاحقاً" variant="quiet" size="sm" onPress={onKeep} />
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

function Round({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}>{children}</View>;
}

function Actions({ onDiscard, onUpload, uploadLabel }: { onDiscard: () => void; onUpload: () => void; uploadLabel: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Button label="حذف" icon="trash-can-outline" variant="dangerOutline" onPress={onDiscard} style={{ flex: 2, paddingHorizontal: spacing.sm }} />
      <Button label={uploadLabel} accessibilityLabel="تفريغ" icon="cloud-upload-outline" onPress={onUpload} style={{ flex: 3, paddingHorizontal: spacing.sm }} />
    </View>
  );
}

/** Manual tracking: drops a point here, now. Greyed until the recording runs. */
function PinButton({ onPress, disabled = false }: { onPress: () => void; disabled?: boolean }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="تثبيت نقطة"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 60,
        height: 60,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: disabled ? colors.border : `${colors.primary}80`,
        backgroundColor: pressed ? colors.primarySoft : colors.surfaceRaised,
      })}
    >
      <Icon name="map-marker" size={24} color={disabled ? 'textSubtle' : 'primary'} />
      <AppText variant="caption" weight="bold" color={disabled ? 'textSubtle' : 'text'}>
        دبوس
      </AppText>
    </Pressable>
  );
}

/** Listen to the recording before uploading it. */
function PreviewPlayer({ uri }: { uri: string }) {
  const { colors, radius, spacing } = useTheme();
  const player = useAudioPlayer(uri);
  const { playing, currentTime, duration } = useAudioPlayerStatus(player);
  const ended = duration > 0 && currentTime >= duration - 0.25;

  const toggle = async () => {
    if (playing) return player.pause();
    // Out of recording mode, or an iPhone plays it through the ear speaker.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    if (ended) await player.seekTo(0);
    player.play();
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'إيقاف الاستماع' : 'الاستماع للتسجيل'} hitSlop={6} onPress={() => void toggle()}>
        <Icon name={playing ? 'pause-circle' : 'play-circle'} size={38} color="primary" />
      </Pressable>
      <View style={{ flex: 1, height: 5, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%`, backgroundColor: colors.primary }} />
      </View>
      <AppText variant="caption" weight="bold" color="textMuted" style={{ writingDirection: 'ltr' }}>
        {`${formatDuration(currentTime)} / ${formatDuration(duration)}`}
      </AppText>
    </View>
  );
}
