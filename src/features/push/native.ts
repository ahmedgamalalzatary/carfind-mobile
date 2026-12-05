// Firebase Cloud Messaging behind the Messaging the push manager uses. Builds without the Firebase
// config files (GitHub secrets) have no Firebase app, and push is simply unavailable.
import { getApps } from '@react-native-firebase/app';
import { AuthorizationStatus, getMessaging, getToken, onMessage, onTokenRefresh, requestPermission } from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Messaging } from './push';

export const firebaseMessaging: Messaging = {
  available() {
    try {
      return getApps().length > 0;
    } catch {
      return false;
    }
  },
  async requestPermission() {
    if (Platform.OS === 'android') {
      // Android 13+ asks; older versions allow notifications by default.
      if (Number(Platform.Version) < 33) return true;
      const result = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }
    const status = await requestPermission(getMessaging());
    return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
  },
  getToken: () => getToken(getMessaging()),
  onTokenRefresh: (cb) => onTokenRefresh(getMessaging(), cb),
  onMessage: (cb) => onMessage(getMessaging(), (m) => cb({ title: m.notification?.title, body: m.notification?.body })),
};
