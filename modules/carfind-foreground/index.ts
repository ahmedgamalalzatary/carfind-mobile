// Keeps live check and recording alive with the screen locked: an Android foreground service with an
// ongoing notification; nothing to do on iOS. Also tells whether a call is ringing or connected.
// Missing in Expo Go and tests, where it does nothing.
import { requireOptionalNativeModule } from 'expo';

type CarfindForegroundModule = {
  start(title: string, text: string): boolean;
  stop(): boolean;
  isInCall(): boolean;
  ensureChannel?(id: string, name: string): boolean;
  playAlarm?(): boolean;
  stopAlarm?(): void;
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

/** The wanted-plate voice on Android's alarm channel; false where there is none (iOS, tests), so the caller plays it itself. */
export function playAlarm(): boolean {
  try {
    return native?.playAlarm?.() ?? false;
  } catch {
    return false;
  }
}

export function stopAlarm(): void {
  try {
    native?.stopAlarm?.();
  } catch {
    // Nothing to stop.
  }
}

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
