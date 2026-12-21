// The player inside a recording's card, as in the first app: play, a bar to tap for another place, the time
// and the speed. The audio is downloaded the first time it is played; only one card plays at a time.
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Icon, useToast } from '@/components/ui';
import { downloadTarget } from '@/features/files/pick';
import { formatDuration } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { MIC_BUSY, nextSpeed, preparePlayback, seekFraction } from '@/lib/playback';
import { useTheme } from '@/theme';

import { downloadRecordingAudio } from './api';

/** Audio already on the phone, by recording. */
const downloaded = new Map<string, string>();

type FaceProps = {
  playing?: boolean;
  loading?: boolean;
  position?: number;
  duration: number | null;
  speed?: number;
  onToggle: () => void;
  onSeek?: (fraction: number) => void;
  onSpeed?: () => void;
};

function Face({ playing = false, loading = false, position = 0, duration, speed = 1, onToggle, onSeek, onSpeed }: FaceProps) {
  const { colors, radius, spacing } = useTheme();
  const [width, setWidth] = useState(0);
  const done = duration ? Math.min(1, position / duration) : 0;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: playing ? `${colors.primary}80` : colors.border,
        backgroundColor: colors.inset,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? 'إيقاف الصوت' : 'تشغيل الصوت'}
        accessibilityState={{ busy: loading }}
        disabled={loading}
        hitSlop={6}
        onPress={() => {
          tick.selection();
          onToggle();
        }}
        style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.primaryPressed : colors.primary })}
      >
        {loading ? <ActivityIndicator size="small" color={colors.textOnPrimary} /> : <Icon name={playing ? 'pause' : 'play'} size={24} color="textOnPrimary" />}
      </Pressable>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel="موضع الصوت"
          accessibilityValue={{ text: formatDuration(position) }}
          disabled={!onSeek}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          onPress={({ nativeEvent }) => onSeek?.(seekFraction(nativeEvent.locationX, width, I18nManager.isRTL))}
          style={{ height: 24, justifyContent: 'center' }}
        >
          <View pointerEvents="none" style={{ height: 5, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${done * 100}%`, backgroundColor: colors.primary }} />
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="caption" weight="semibold" color="textMuted" style={{ writingDirection: 'ltr' }}>
            {`${formatDuration(position)} / ${duration ? formatDuration(duration) : '--:--'}`}
          </AppText>
          {onSpeed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`سرعة الصوت ${speed}`}
              hitSlop={10}
              onPress={() => {
                tick.light();
                onSpeed();
              }}
              style={{ paddingHorizontal: spacing.sm, borderRadius: radius.sm - 4, borderWidth: 1, borderColor: speed > 1 ? colors.primary : colors.border, backgroundColor: speed > 1 ? colors.primarySoft : colors.surfaceRaised }}
            >
              <AppText variant="caption" weight="bold" color={speed > 1 ? 'primary' : 'textMuted'}>{`${speed}x`}</AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Plays a file on the phone. `autoPlay`: the user already pressed play, before the file was here. */
export function AudioBar({ uri, autoPlay = false }: { uri: string; autoPlay?: boolean }) {
  const toast = useToast();
  const player = useAudioPlayer(uri);
  const { playing, currentTime, duration } = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(1);
  const started = useRef(false);

  const play = useCallback(async () => {
    if (await preparePlayback()) player.play();
    else toast.show(MIC_BUSY, 'warning');
  }, [player, toast]);

  useEffect(() => {
    if (!autoPlay || started.current) return;
    started.current = true;
    void play();
  }, [autoPlay, play]);

  const toggle = async () => {
    if (playing) return player.pause();
    if (duration > 0 && currentTime >= duration - 0.25) await player.seekTo(0);
    await play();
  };

  return (
    <Face
      playing={playing}
      position={currentTime}
      duration={duration || null}
      speed={speed}
      onToggle={() => void toggle()}
      onSeek={duration ? (fraction) => void player.seekTo(fraction * duration) : undefined}
      onSpeed={() => {
        const next = nextSpeed(speed);
        setSpeed(next);
        player.setPlaybackRate(next);
      }}
    />
  );
}

/** The bar of a recording on the server. Not `active`: only its face; pressing play makes it the one. */
export function RecordingAudio({ id, name, seconds, active, onPlay, onFail }: { id: string; name: string; seconds: number | null; active: boolean; onPlay: () => void; onFail: () => void }) {
  if (!active) return <Face duration={seconds} onToggle={onPlay} />;
  return <DownloadedAudio id={id} name={name} seconds={seconds} onFail={onFail} />;
}

function DownloadedAudio({ id, name, seconds, onFail }: { id: string; name: string; seconds: number | null; onFail: () => void }) {
  const toast = useToast();
  const [uri, setUri] = useState(() => downloaded.get(id) ?? null);
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  }, [onFail]);

  useEffect(() => {
    if (uri) return undefined;
    const controller = new AbortController();
    downloadRecordingAudio(api(), id, downloadTarget(`${name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'تسجيل'}.m4a`), controller.signal).then(
      (file) => {
        downloaded.set(id, file);
        setUri(file);
      },
      (error: unknown) => {
        const apiError = toApiError(error);
        if (apiError.kind === 'cancelled') return;
        toast.show(apiError.message, 'error');
        fail.current();
      },
    );
    return () => controller.abort();
  }, [uri, id, name, toast]);

  return uri ? <AudioBar uri={uri} autoPlay /> : <Face loading duration={seconds} onToggle={() => undefined} />;
}
