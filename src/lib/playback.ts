// Listening to a recording. Playing takes the phone's audio out of recording mode, which would cut off a
// recording or a live check that is running: then it does not play.
import { setAudioModeAsync } from 'expo-audio';

import { isRecordingActive } from './alerts';

export const MIC_BUSY = 'لا يمكن الاستماع أثناء التسجيل أو التشييك المباشر.';

/** True when the sound may play now; it then comes from the loudspeaker, even in silent mode. */
export async function preparePlayback(): Promise<boolean> {
  if (isRecordingActive()) return false;
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  return true;
}

const SPEEDS = [1, 1.5, 2];

export const nextSpeed = (speed: number) => SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;

/** Where a tap at `x` falls on a bar of this width, 0 to 1 from its start (the right, in Arabic). */
export function seekFraction(x: number, width: number, rightToLeft: boolean): number {
  if (width <= 0) return 0;
  const fromLeft = Math.min(1, Math.max(0, x / width));
  return rightToLeft ? 1 - fromLeft : fromLeft;
}
