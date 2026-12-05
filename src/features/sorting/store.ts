// Sorting state kept between visits: the job the user started and waits for, and the latest-job card
// the user hid. A referral file opened from another app waits here until the sorting screen takes it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type SortingState = {
  /** The job started from this phone; its end is announced once. */
  watchingJobId: string | null;
  hiddenJobId: string | null;
  watch: (id: string) => void;
  stopWatching: () => void;
  hide: (id: string) => void;
};

export const useSortingStore = create<SortingState>()(
  persist(
    (set) => ({
      watchingJobId: null,
      hiddenJobId: null,
      watch: (id) => set({ watchingJobId: id, hiddenJobId: null }),
      stopWatching: () => set({ watchingJobId: null }),
      hide: (id) => set({ hiddenJobId: id }),
    }),
    {
      name: 'sorting',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ watchingJobId, hiddenJobId }) => ({ watchingJobId, hiddenJobId }),
    },
  ),
);

/** A spreadsheet opened with the app ("Open with"), not yet taken by the sorting screen. */
export const useIncomingFile = create<{ uri: string | null; receive: (uri: string) => void; clear: () => void }>()((set) => ({
  uri: null,
  receive: (uri) => set({ uri }),
  clear: () => set({ uri: null }),
}));
