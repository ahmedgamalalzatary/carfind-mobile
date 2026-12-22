// What the live-check screen shows. The plates of the last session are kept on the phone, so they
// survive an app restart (contract 5); the rest lives only while the app runs.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PlateResult } from '@/features/checks/rules';

import { upsertPlate, type LivePlate, type PlatePlace, type SessionInfo } from './rules';

export type LiveStatus = 'idle' | 'connecting' | 'running' | 'reconnecting' | 'stopping';

export type LiveSessionInfo = { id: string; displayName: string };

type LiveState = {
  status: LiveStatus;
  session: LiveSessionInfo | null;
  plates: LivePlate[];
  /** Wanted plates the driver has not closed yet, the newest last. */
  wanted: LivePlate[];
  /** Whose plates these are: several people may use one phone. */
  ownerId: string | null;
  startedAt: number | null;
  lastPlateAt: number | null;
  /** A message for the user: why the session stopped, a reconnect, a refusal. */
  notice: { tone: 'info' | 'warning' | 'danger'; text: string } | null;
  setStatus: (status: LiveStatus) => void;
  sessionStarted: (session: LiveSessionInfo, now: number) => void;
  plateChecked: (plate: PlateResult, now: number, place?: PlatePlace) => void;
  seen: (id: number) => void;
  removePlate: (id: number) => void;
  belongTo: (userId: string) => void;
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
      wanted: [],
      ownerId: null,
      startedAt: null,
      lastPlateAt: null,
      notice: null,
      setStatus: (status) => set({ status }),
      sessionStarted: (session, now) =>
        set((s) => ({ status: 'running', session, startedAt: s.startedAt ?? now, lastPlateAt: s.lastPlateAt })),
      plateChecked: (plate, now, place) => {
        const checked: LivePlate = { ...plate, ...place, at: now };
        // A corrected plate leaves the line, and joins it again only if it is still wanted.
        const others = get().wanted.filter((p) => p.id !== plate.id);
        set((s) => ({
          plates: upsertPlate(s.plates, checked),
          wanted: plate.isMatched ? [...others, checked] : others,
          lastPlateAt: now,
          // "The connection is back" has been proven.
          notice: s.notice?.tone === 'info' ? null : s.notice,
        }));
      },
      seen: (id) => set((s) => ({ wanted: s.wanted.filter((p) => p.id !== id) })),
      removePlate: (id) => set((s) => ({ plates: s.plates.filter((p) => p.id !== id), wanted: s.wanted.filter((p) => p.id !== id) })),
      belongTo: (userId) => {
        if (get().ownerId !== userId) set({ ownerId: userId, plates: [], wanted: [], session: null, notice: null });
      },
      setNotice: (notice) => set({ notice }),
      ended: () => set({ status: 'idle', startedAt: null, lastPlateAt: null }),
      clearPlates: () => {
        if (get().status === 'idle') set({ plates: [], wanted: [], session: null, notice: null });
      },
    }),
    {
      name: 'live-check',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ plates, session, ownerId }) => ({ plates, session, ownerId }),
    },
  ),
);

export const EMPTY_LIVE_INFO: SessionInfo = { recorderName: '', district: '', street: '', excelSheetName: '' };

/** The session details typed on the live check page; they stay on the phone, so they are there the next day. */
export const useLiveForm = create<{ info: SessionInfo; setInfo: (patch: Partial<SessionInfo>) => void }>()(
  persist(
    (set) => ({
      info: EMPTY_LIVE_INFO,
      setInfo: (patch) => set((s) => ({ info: { ...s.info, ...patch } })),
    }),
    { name: 'live-check-form', version: 1, storage: createJSONStorage(() => AsyncStorage), partialize: ({ info }) => ({ info }) },
  ),
);
