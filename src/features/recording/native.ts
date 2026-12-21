// The real pieces behind RecordingController: expo-audio's recorder (AAC), the GPS and the call state.
import {
  AudioQuality,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import * as Location from 'expo-location';

import { setRecordingActive } from '@/lib/alerts';
import { levelOf } from '@/lib/voiceMeter';

import { isInCall } from '../../../modules/carfind-foreground';
import type { Fix, Recorder, RecorderDeps } from './recorder';

/** Contract 6: AAC in m4a, mono, 44.1 kHz, about 96 kbps. */
export const RECORDING_OPTIONS: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 44_100,
  numberOfChannels: 1,
  bitRate: 96_000,
  // The wave on the recording card moves with the voice.
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH },
  web: { mimeType: 'audio/webm', bitsPerSecond: 96_000 },
};

/** The recorder comes from useAudioRecorder (a hook), so the screen owns it and passes a getter. */
export function audioRecorder(get: () => AudioRecorder): Recorder {
  return {
    async prepare() {
      setRecordingActive(true);
      try {
        await setAudioModeAsync({
          allowsRecording: true,
          // Keeps recording with the screen locked (expo-audio's own background recording).
          allowsBackgroundRecording: true,
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: 'doNotMix',
        });
        await get().prepareToRecordAsync();
      } catch (error) {
        setRecordingActive(false);
        throw error;
      }
    },
    record: () => get().record(),
    pause: () => get().pause(),
    async stop() {
      const recorder = get();
      try {
        await recorder.stop();
      } finally {
        setRecordingActive(false);
      }
      return recorder.uri;
    },
    elapsedMs: () => get().currentTime * 1000,
    level: () => levelOf(get().getStatus().metering),
  };
}

export async function micPermission(): Promise<boolean> {
  const permission = await requestRecordingPermissionsAsync();
  return permission.granted;
}

const toFix = (position: Location.LocationObject): Fix => ({
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  accuracy: position.coords.accuracy ?? null,
  timestamp: position.timestamp,
});

export const gpsTracker: RecorderDeps['tracker'] = {
  async watch(intervalMs, onFix) {
    const subscription = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: intervalMs, distanceInterval: 0 },
      (position) => onFix(toFix(position)),
    );
    return () => subscription.remove();
  },
  async current() {
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return toFix(position);
  },
};

export const callState: RecorderDeps['calls'] = { inCall: isInCall };
