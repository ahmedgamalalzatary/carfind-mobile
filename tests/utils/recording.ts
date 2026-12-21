// Fake microphone recorder, GPS, call state and service for the recording controller.
import type { Fix, RecorderDeps, RecordingDraft } from '@/features/recording/recorder';

/** A recorder whose clock runs only while it records (fake timers move Date.now). */
export function fakeRecorder(uri: string | null = 'file:///cache/rec-1.m4a') {
  let total = 0;
  let since: number | null = null;
  const recorder = {
    prepare: jest.fn(async () => undefined),
    record: jest.fn(() => {
      since ??= Date.now();
    }),
    pause: jest.fn(() => {
      if (since !== null) total += Date.now() - since;
      since = null;
    }),
    stop: jest.fn(async () => {
      recorder.pause();
      return uri;
    }),
    elapsedMs: () => total + (since !== null ? Date.now() - since : 0),
  };
  return recorder;
}

export const fix = (overrides: Partial<Fix> = {}): Fix => ({ latitude: 24.7, longitude: 46.7, accuracy: 8, timestamp: Date.now(), ...overrides });

export function recorderDeps(overrides: Partial<RecorderDeps> = {}) {
  const stopWatch = jest.fn();
  let onFix: ((f: Fix) => void) | null = null;
  const base = {
    recorder: fakeRecorder(),
    tracker: {
      watch: jest.fn(async (_intervalMs: number, cb: (f: Fix) => void) => {
        onFix = cb;
        return stopWatch;
      }),
      current: jest.fn(async () => fix()),
    },
    calls: { inCall: jest.fn(() => false) },
    background: { start: jest.fn(), stop: jest.fn() },
    keepAwake: { activate: jest.fn(), deactivate: jest.fn() },
    alerts: { gentle: jest.fn(), countdownPulse: jest.fn() },
    permission: jest.fn(async () => true),
    drop: jest.fn(),
    save: jest.fn((_draft: RecordingDraft): string | Promise<string> => 'p1'),
  };
  // Overrides replace pieces; the result keeps the fakes' jest types for the tests.
  const d = { ...base, ...overrides } as typeof base;
  return Object.assign(d, {
    stopWatch,
    /** The GPS reports a position. */
    gps: (f: Partial<Fix> = {}) => onFix?.(fix(f)),
  });
}
