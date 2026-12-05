// What the recording screen shows while a recording runs. Lives only while the app runs: a
// finished recording is kept in the pending list (pending.ts).
import { create } from 'zustand';

export type RecorderStatus = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping';

type Notice = { tone: 'info' | 'warning' | 'danger' | 'success'; text: string } | null;

type RecorderState = {
  status: RecorderStatus;
  elapsedMs: number;
  /** GPS points taken so far, and the accuracy of the last fix (m). */
  points: number;
  accuracy: number | null;
  pausedByCall: boolean;
  notice: Notice;
  /** The recording just saved, waiting for "تفريغ" or "حذف". */
  savedId: string | null;
  set: (patch: Partial<Omit<RecorderState, 'set' | 'reset'>>) => void;
  reset: () => void;
};

const initial = {
  status: 'idle' as RecorderStatus,
  elapsedMs: 0,
  points: 0,
  accuracy: null,
  pausedByCall: false,
  notice: null,
  savedId: null,
};

export const useRecorderStore = create<RecorderState>()((set) => ({
  ...initial,
  set: (patch) => set(patch),
  reset: () => set(initial),
}));
