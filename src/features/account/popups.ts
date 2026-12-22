// Settings, change password and the super admin's message to everyone open over the page the user is on, as in
// the first app: from the side menu, the profile or the system page. One at a time.
import { create } from 'zustand';

export type AccountPopup = 'settings' | 'password' | 'broadcast';

export const useAccountPopup = create<{ open: AccountPopup | null; show: (popup: AccountPopup) => void; close: () => void }>()((set) => ({
  open: null,
  show: (open) => set({ open }),
  close: () => set({ open: null }),
}));
