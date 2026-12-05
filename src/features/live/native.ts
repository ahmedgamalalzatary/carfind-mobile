// The real pieces behind LiveSession: the SignalR hub, the microphone stream and the GPS watch.
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { requestRecordingPermissionsAsync, setAudioModeAsync, type AudioStream } from 'expo-audio';
import * as Location from 'expo-location';

import { api } from '@/api';
import { serverConfig } from '@/config/env';
import { fetchPermissions } from '@/features/auth/api';
import { setRecordingActive } from '@/lib/alerts';
import { useSession } from '@/stores/session';

import type { AudioSource, Hub, LocationSource } from './session';

/** Retry delays after a drop (ms); then the connection gives up and the session ends. */
const RECONNECT_DELAYS = [0, 2_000, 5_000, 10_000, 20_000];

export function createLiveHub(): Hub {
  return new HubConnectionBuilder()
    .withUrl(`${serverConfig().hubsBaseUrl}/live-check`, {
      // An authenticated request first, so an expired access token is refreshed before the hub uses it.
      accessTokenFactory: async () => {
        await fetchPermissions(api()).catch(() => undefined);
        return useSession.getState().session?.accessToken ?? '';
      },
    })
    .withAutomaticReconnect(RECONNECT_DELAYS)
    .configureLogging(LogLevel.None)
    .build() as unknown as Hub;
}

export const MIC_PERMISSION_MESSAGE = 'يحتاج التشييك المباشر إذن الميكروفون. اسمح به من إعدادات التطبيق.';

/**
 * The microphone as an AudioSource, over expo-audio's native PCM stream. The stream comes from
 * useAudioStream (a hook), so the screen owns it and passes a getter; `listener` receives its buffers.
 */
export function micSource(
  stream: () => AudioStream,
  listener: { current: ((data: ArrayBuffer, rate: number, channels: number) => void) | null },
): AudioSource {
  return {
    async start(onBuffer) {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error(MIC_PERMISSION_MESSAGE);
      setRecordingActive(true);
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'duckOthers',
      });
      listener.current = onBuffer;
      try {
        await stream().start();
      } catch (error) {
        listener.current = null;
        setRecordingActive(false);
        throw error;
      }
    },
    stop() {
      listener.current = null;
      setRecordingActive(false);
      try {
        stream().stop();
      } catch {
        // Not running.
      }
    },
  };
}

/** Positions every few seconds while the session runs (contract 5: location sent regularly). */
export const gpsSource: LocationSource = {
  async watch(onFix) {
    const subscription = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 5_000, distanceInterval: 5 },
      (position) => {
        const { latitude, longitude } = position.coords;
        if (latitude !== 0 || longitude !== 0) onFix(latitude, longitude);
      },
    );
    return () => subscription.remove();
  },
};
