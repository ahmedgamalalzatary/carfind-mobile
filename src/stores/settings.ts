// App settings kept on the phone between starts: the theme (contract 0) and the email "remember me"
// saved (contract 3; the email only, never the password).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';

type SettingsState = {
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => void;
  rememberedEmail: string | null;
  setRememberedEmail: (email: string | null) => void;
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
      setRememberedEmail: (rememberedEmail) => set({ rememberedEmail }),
      pushEnabled: true,
      setPushEnabled: (pushEnabled) => set({ pushEnabled }),
      pushToken: null,
      setPushToken: (pushToken) => set({ pushToken }),
    }),
    {
      name: 'settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ themePreference, rememberedEmail, pushEnabled, pushToken }) => ({ themePreference, rememberedEmail, pushEnabled, pushToken }),
    },
  ),
);
