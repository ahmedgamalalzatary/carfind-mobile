// Strong alerts (contract 5, 16): the wanted-plate sound plays loudly even in silent mode, with a
// strong repeating vibration; light, gentle and countdown patterns for the other moments.
// Alerts never throw: a sound that cannot play must not break a check.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';

/** Android patterns: wait, buzz, wait, buzz… (ms). iOS buzzes with its own fixed length. */
export const VIBRATION = {
  strong: [0, 700, 200, 700, 200, 700],
  light: 60,
  gentle: [0, 120, 120, 120],
  countdown: 90,
} as const;

/** The wanted alert stops by itself after this, if nobody stops it first. */
const WANTED_MAX_MS = 8_000;

let player: AudioPlayer | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
/** Bumped by every alert and stop; a sound still loading plays only if nothing happened since. */
let generation = 0;
/** While live check or a recording runs, the alarm must not switch the audio session out of recording. */
let recording = false;

export function setRecordingActive(active: boolean) {
  recording = active;
}

function wantedPlayer(): AudioPlayer {
  player ??= createAudioPlayer(require('../../assets/audio/wanted-alert.m4a'));
  return player;
}

async function playWantedSound(mine: number) {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'duckOthers',
      allowsRecording: recording,
      allowsBackgroundRecording: recording,
    });
    if (mine !== generation) return;
    const sound = wantedPlayer();
    sound.volume = 1;
    await sound.seekTo(0);
    if (mine !== generation) return;
    sound.play();
  } catch {
    // The vibration still tells the user.
  }
}

export const alerts = {
  /** A wanted plate: sound + strong vibration until stop() or a few seconds pass. */
  async wanted(): Promise<void> {
    alerts.stop();
    const mine = generation;
    Vibration.vibrate([...VIBRATION.strong], true);
    stopTimer = setTimeout(() => alerts.stop(), WANTED_MAX_MS);
    await playWantedSound(mine);
  },
  /** A clean plate from a manual check. */
  clean() {
    Vibration.vibrate(VIBRATION.light);
  },
  /** A soft warning, e.g. one minute of recording left. */
  gentle() {
    Vibration.vibrate([...VIBRATION.gentle]);
  },
  /** One pulse per second in the last seconds of a recording. */
  countdownPulse() {
    Vibration.vibrate(VIBRATION.countdown);
  },
  stop() {
    generation += 1;
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = null;
    Vibration.cancel();
    try {
      player?.pause();
    } catch {
      // Nothing to stop.
    }
  },
};
