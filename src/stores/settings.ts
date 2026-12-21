// App settings kept on the phone between starts: the theme (contract 0) and the accounts "remember me"
// saved (contract 3; name and email only, never the password).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { forgetAccount, rememberAccount, type SavedAccount } from '@/features/auth/savedAccounts';

export type ThemePreference = 'system' | 'light' | 'dark';

type SettingsState = {
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => void;
  /** The email the login screen opens with: the last remembered sign-in. */
  rememberedEmail: string | null;
  /** Accounts offered on the login screen, the last used first. */
  savedAccounts: SavedAccount[];
  rememberAccount: (account: SavedAccount) => void;
  /** Takes the account off the list; the login screen opens empty next time. */
  forgetAccount: (email: string) => void;
  /** Push notifications on (default) or turned off by the user (contract 12, 14). */
  pushEnabled: boolean;
  setPushEnabled: (enabled: boolean) => void;
  /** The FCM token last sent to the server, to remove it on logout or when push is turned off. */
  pushToken: string | null;
  setPushToken: (token: string | null) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'system',
      setThemePreference: (themePreference) => set({ themePreference }),
      rememberedEmail: null,
      savedAccounts: [],
      rememberAccount: (account) =>
        set((s) => ({ rememberedEmail: account.email.trim(), savedAccounts: rememberAccount(s.savedAccounts, account) })),
      forgetAccount: (email) => set((s) => ({ rememberedEmail: null, savedAccounts: forgetAccount(s.savedAccounts, email) })),
      pushEnabled: true,
      setPushEnabled: (pushEnabled) => set({ pushEnabled }),
      pushToken: null,
      setPushToken: (pushToken) => set({ pushToken }),
    }),
    {
      name: 'settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ themePreference, rememberedEmail, savedAccounts, pushEnabled, pushToken }) => ({
        themePreference,
        rememberedEmail,
        savedAccounts,
        pushEnabled,
        pushToken,
      }),
    },
  ),
);
