// Strong alerts (contract 5, 16): the wanted-plate sound plays loudly even in silent mode, with a
// strong repeating vibration; light, gentle and countdown patterns for the other moments.
// Alerts never throw: a sound that cannot play must not break a check.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';

import { playAlarm, stopAlarm } from '../../modules/carfind-foreground';

/** Android patterns: wait, buzz, wait, buzz… (ms). iOS buzzes with its own fixed length. */
export const VIBRATION = {
  strong: [0, 700, 200, 700, 200, 700],
  light: 75,
  gentle: [0, 120, 120, 120],
  /** Live check stopped by itself: the driver has to look. */
  sessionEnded: [0, 220, 100, 220, 100, 450],
  /** The end of a recording: at 30 s left, every other second, each second, the last five, and time's up. */
  countdown: { start: [0, 220, 100, 220, 100, 300], slow: 180, steady: 220, urgent: [0, 280, 80, 180], end: [0, 500, 150, 500] },
} as const;

/** The wanted alert stops by itself after this, if nobody stops it first. */
export const WANTED_MAX_MS = 8_000;

let player: AudioPlayer | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
/** Bumped by every alert and stop; a sound still loading plays only if nothing happened since. */
let generation = 0;
/** While live check or a recording runs, the alarm must not switch the audio session out of recording. */
let recording = false;

export function setRecordingActive(active: boolean) {
  recording = active;
}

export const isRecordingActive = () => recording;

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
    // Android has an alarm channel of its own; elsewhere the player below is as loud as the media volume.
    if (!playAlarm()) await playWantedSound(mine);
  },
  /** A clean plate from a manual check. */
  clean() {
    Vibration.vibrate(VIBRATION.light);
  },
  /** A soft warning, e.g. one minute of recording left. */
  gentle() {
    Vibration.vibrate([...VIBRATION.gentle]);
  },
  /** Live check ended without the driver ending it. */
  sessionEnded() {
    Vibration.vibrate([...VIBRATION.sessionEnded]);
  },
  /** Live check's microphone stopped hearing (a call, another app, a stopped recorder): the driver has to look. */
  micLost() {
    Vibration.vibrate([...VIBRATION.sessionEnded]);
  },
  /** The last seconds of a recording, stronger as they run out. */
  countdownPulse(kind: keyof typeof VIBRATION.countdown) {
    const buzz = VIBRATION.countdown[kind];
    Vibration.vibrate(typeof buzz === 'number' ? buzz : [...buzz]);
  },
  stop() {
    generation += 1;
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = null;
    Vibration.cancel();
    stopAlarm();
    try {
      player?.pause();
    } catch {
      // Nothing to stop.
    }
  },
};
