// Settings and change password open over the page the user is on, as in the first app: from the side
// menu or the profile. One at a time.
import { create } from 'zustand';

export type AccountPopup = 'settings' | 'password';

export const useAccountPopup = create<{ open: AccountPopup | null; show: (popup: AccountPopup) => void; close: () => void }>()((set) => ({
  open: null,
  show: (open) => set({ open }),
  close: () => set({ open: null }),
}));
