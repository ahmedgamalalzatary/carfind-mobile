// Keeps live check and recording alive with the screen locked: an Android foreground service with an
// ongoing notification; nothing to do on iOS. Also tells whether a call is ringing or connected.
// Missing in Expo Go and tests, where it does nothing.
import { requireOptionalNativeModule } from 'expo';

type CarfindForegroundModule = {
  start(title: string, text: string): boolean;
  stop(): boolean;
  isInCall(): boolean;
  ensureChannel?(id: string, name: string): boolean;
};

const native = requireOptionalNativeModule<CarfindForegroundModule>('CarfindForeground');

export const foregroundService = {
  start(title: string, text: string): boolean {
    try {
      return native?.start(title, text) ?? false;
    } catch {
      return false;
    }
  },
  stop(): void {
    try {
      native?.stop();
    } catch {
      // Already stopped.
    }
  },
};

/** Creates the Android notification channel pushes arrive on (no-op elsewhere). */
export function ensureNotificationChannel(id: string, name: string): void {
  try {
    native?.ensureChannel?.(id, name);
  } catch {
    // The system's default channel still shows the notification.
  }
}

/** True while a phone or VoIP call rings or is connected; false when it cannot tell. */
export function isInCall(): boolean {
  try {
    return native?.isInCall() ?? false;
  } catch {
    return false;
  }
}
