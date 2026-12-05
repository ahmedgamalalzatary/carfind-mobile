// The location guard (contract 16): checks and recordings need a fresh, accurate GPS fix, never 0,0.
// getFreshFix checks the phone's location service and the permission, then watches the GPS until a
// fix is good enough or the time runs out. Screens use useLocationGuard for the dialogs.
import * as Location from 'expo-location';

export type Fix = { latitude: number; longitude: number; accuracy: number | null; timestamp: number };

export type LocationFailure = 'servicesOff' | 'denied' | 'blocked' | 'noFix' | 'cancelled';

export class LocationError extends Error {
  readonly reason: LocationFailure;
  constructor(reason: LocationFailure) {
    super(LOCATION_MESSAGES[reason]);
    this.name = 'LocationError';
    this.reason = reason;
  }
}

export const LOCATION_MESSAGES: Record<LocationFailure, string> = {
  servicesOff: 'خدمة الموقع (GPS) متوقفة في الهاتف. شغّلها ثم حاول مرة أخرى.',
  denied: 'يحتاج التطبيق إذن الموقع لتسجيل مكان اللوحة.',
  blocked: 'إذن الموقع مرفوض. افتح إعدادات التطبيق واسمح بالوصول إلى الموقع.',
  noFix: 'تعذّر تحديد موقع دقيق. اخرج إلى مكان مفتوح وحاول مرة أخرى.',
  cancelled: 'تم الإلغاء.',
};

export type FixOptions = {
  /** A fix older than this is stale (default 15 s). */
  maxAgeMs?: number;
  /** Worst accepted accuracy radius in metres (default 50). */
  maxAccuracyM?: number;
  /** How long to wait for a good fix (default 20 s). */
  timeoutMs?: number;
  /** The accuracy radius of each fix while waiting, for the progress text. */
  onProgress?: (accuracyM: number | null) => void;
  signal?: AbortSignal;
};

export function isUsableFix(
  position: Location.LocationObject,
  now: number,
  { maxAgeMs, maxAccuracyM }: { maxAgeMs: number; maxAccuracyM: number },
): boolean {
  const { latitude, longitude, accuracy } = position.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
  if (latitude === 0 && longitude === 0) return false;
  if (now - position.timestamp > maxAgeMs) return false;
  // iOS reports a negative accuracy for an invalid fix.
  return accuracy !== null && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= maxAccuracyM;
}

async function ensurePermission(): Promise<void> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (permission.granted) return;
  if (!permission.canAskAgain) throw new LocationError('blocked');
  permission = await Location.requestForegroundPermissionsAsync();
  if (permission.granted) return;
  throw new LocationError(permission.canAskAgain ? 'denied' : 'blocked');
}

export async function getFreshFix(options: FixOptions = {}): Promise<Fix> {
  const { maxAgeMs = 15_000, maxAccuracyM = 50, timeoutMs = 20_000, onProgress, signal } = options;
  if (signal?.aborted) throw new LocationError('cancelled');
  if (!(await Location.hasServicesEnabledAsync())) throw new LocationError('servicesOff');
  await ensurePermission();
  if (signal?.aborted) throw new LocationError('cancelled');

  return new Promise<Fix>((resolve, reject) => {
    let subscription: Location.LocationSubscription | null = null;
    let done = false;

    const finish = (result: { fix: Fix } | { error: LocationError }) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      subscription?.remove();
      if ('fix' in result) resolve(result.fix);
      else reject(result.error);
    };
    const onAbort = () => finish({ error: new LocationError('cancelled') });
    const timer = setTimeout(() => finish({ error: new LocationError('noFix') }), timeoutMs);
    signal?.addEventListener('abort', onAbort);

    Location.watchPositionAsync({ accuracy: Location.Accuracy.Highest, timeInterval: 1000, distanceInterval: 0 }, (position) => {
      if (isUsableFix(position, Date.now(), { maxAgeMs, maxAccuracyM })) {
        const { latitude, longitude, accuracy } = position.coords;
        finish({ fix: { latitude, longitude, accuracy, timestamp: position.timestamp } });
      } else {
        onProgress?.(position.coords.accuracy);
      }
    }).then(
      (sub) => {
        subscription = sub;
        if (done) sub.remove();
      },
      () => finish({ error: new LocationError('noFix') }),
    );
  });
}
