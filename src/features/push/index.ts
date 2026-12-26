// The app's one PushManager, wired to Firebase, the server and the saved on/off choice.
import { api } from '@/api';
import { BRAND } from '@/config/brand';
import { useSettings } from '@/stores/settings';

import { firebaseMessaging } from './native';
import { PushManager } from './push';

/** The Android channel pushes arrive on (also set as FCM's default in firebase.json). The id never changes. */
export const PUSH_CHANNEL = { id: 'carfind_alerts', name: `تنبيهات ${BRAND.nameAr}` };

/** Set by PushRegistrar to the app's toast, for messages that arrive in the foreground. */
let notifier: ((title: string, body: string) => void) | null = null;
export const setPushNotifier = (fn: typeof notifier) => {
  notifier = fn;
};

export const push = new PushManager({
  messaging: firebaseMessaging,
  register: (token) => api().post('/Notifications/device-token', { token }),
  remove: (token) => api().post('/Notifications/device-token/remove', { token }),
  prefs: {
    enabled: () => useSettings.getState().pushEnabled,
    setEnabled: (v) => useSettings.getState().setPushEnabled(v),
    token: () => useSettings.getState().pushToken,
    setToken: (t) => useSettings.getState().setPushToken(t),
  },
  notify: (title, body) => notifier?.(title, body),
});
