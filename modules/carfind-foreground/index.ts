// Keeps live check alive with the screen locked: an Android foreground service with an ongoing
// notification; nothing to do on iOS. Missing in Expo Go and tests, where it does nothing.
import { requireOptionalNativeModule } from 'expo';

type CarfindForegroundModule = {
  start(title: string, text: string): boolean;
  stop(): boolean;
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
