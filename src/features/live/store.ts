// What the live-check screen shows. The plates of the last session are kept on the phone, so they
// survive an app restart (contract 5); the rest lives only while the app runs.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PlateResult } from '@/features/checks/rules';

import { upsertPlate, type LivePlate } from './rules';

export type LiveStatus = 'idle' | 'connecting' | 'running' | 'reconnecting' | 'stopping';

export type LiveSessionInfo = { id: string; displayName: string };

type LiveState = {
  status: LiveStatus;
  session: LiveSessionInfo | null;
  plates: LivePlate[];
  startedAt: number | null;
  lastPlateAt: number | null;
  /** A message for the user: why the session stopped, a reconnect, a refusal. */
  notice: { tone: 'info' | 'warning' | 'danger'; text: string } | null;
  setStatus: (status: LiveStatus) => void;
  sessionStarted: (session: LiveSessionInfo, now: number) => void;
  plateChecked: (plate: PlateResult, now: number) => void;
  setNotice: (notice: LiveState['notice']) => void;
  ended: () => void;
  /** "Clear screen": only when no session runs; the plates stay in the history. */
  clearPlates: () => void;
};

export const useLiveStore = create<LiveState>()(
  persist(
    (set, get) => ({
      status: 'idle',
      session: null,
      plates: [],
      startedAt: null,
      lastPlateAt: null,
      notice: null,
      setStatus: (status) => set({ status }),
      sessionStarted: (session, now) =>
        set((s) => ({ status: 'running', session, startedAt: s.startedAt ?? now, lastPlateAt: s.lastPlateAt })),
      plateChecked: (plate, now) => set({ plates: upsertPlate(get().plates, plate), lastPlateAt: now }),
      setNotice: (notice) => set({ notice }),
      ended: () => set({ status: 'idle', startedAt: null, lastPlateAt: null }),
      clearPlates: () => {
        if (get().status === 'idle') set({ plates: [], session: null, notice: null });
      },
    }),
    {
      name: 'live-check',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ plates, session }) => ({ plates, session }),
    },
  ),
);
