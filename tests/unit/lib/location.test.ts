import * as Location from 'expo-location';

import { getFreshFix, isUsableFix, LocationError } from '@/lib/location';

jest.mock('expo-location', () => ({
  Accuracy: { Highest: 6 },
  hasServicesEnabledAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));

const L = jest.mocked(Location);
const NOW = 1_800_000_000_000;

const position = (latitude: number, longitude: number, accuracy: number | null, timestamp = NOW) =>
  ({ coords: { latitude, longitude, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp }) as Location.LocationObject;

/** watchPositionAsync that sends these positions, one per tick. */
function sends(...positions: Location.LocationObject[]) {
  const remove = jest.fn();
  L.watchPositionAsync.mockImplementation(async (_opts, callback) => {
    positions.forEach((p, i) => setTimeout(() => callback(p), (i + 1) * 10));
    return { remove } as unknown as Location.LocationSubscription;
  });
  return remove;
}

const granted = { status: 'granted', granted: true, canAskAgain: true } as Location.LocationPermissionResponse;
const denied = (canAskAgain: boolean) => ({ status: 'denied', granted: false, canAskAgain }) as Location.LocationPermissionResponse;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  L.hasServicesEnabledAsync.mockResolvedValue(true);
  L.getForegroundPermissionsAsync.mockResolvedValue(granted);
});
afterEach(() => jest.useRealTimers());

async function run<T>(promise: Promise<T>): Promise<T> {
  const settled = promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await jest.advanceTimersByTimeAsync(30_000);
  const result = (await settled) as { value?: T; error?: unknown };
  if ('error' in result) throw result.error;
  return result.value as T;
}

describe('isUsableFix', () => {
  const opts = { maxAgeMs: 15_000, maxAccuracyM: 50 };
  it('refuses 0,0, old, vague and impossible fixes', () => {
    expect(isUsableFix(position(24.7, 46.7, 10), NOW, opts)).toBe(true);
    expect(isUsableFix(position(0, 0, 5), NOW, opts)).toBe(false);
    expect(isUsableFix(position(24.7, 46.7, 10, NOW - 20_000), NOW, opts)).toBe(false);
    expect(isUsableFix(position(24.7, 46.7, 120), NOW, opts)).toBe(false);
    expect(isUsableFix(position(24.7, 46.7, null), NOW, opts)).toBe(false);
    expect(isUsableFix(position(124.7, 46.7, 10), NOW, opts)).toBe(false);
    // iOS marks an invalid fix with a negative accuracy.
    expect(isUsableFix(position(24.7, 46.7, -1), NOW, opts)).toBe(false);
  });
});

describe('getFreshFix', () => {
  it('waits for an accurate fix and reports progress', async () => {
    const remove = sends(position(24.7, 46.7, 300), position(24.7, 46.7, 80), position(24.71, 46.72, 12));
    const onProgress = jest.fn();
    const fix = await run(getFreshFix({ onProgress }));
    expect(fix).toEqual({ latitude: 24.71, longitude: 46.72, accuracy: 12, timestamp: NOW });
    expect(onProgress).toHaveBeenCalledWith(300);
    expect(onProgress).toHaveBeenCalledWith(80);
    expect(remove).toHaveBeenCalled();
  });

  it('says when location services are off', async () => {
    L.hasServicesEnabledAsync.mockResolvedValue(false);
    await expect(run(getFreshFix())).rejects.toMatchObject({ reason: 'servicesOff' });
  });

  it('asks for permission, and tells denied from blocked', async () => {
    L.getForegroundPermissionsAsync.mockResolvedValue(denied(true));
    L.requestForegroundPermissionsAsync.mockResolvedValueOnce(denied(true)).mockResolvedValueOnce(denied(false));
    await expect(run(getFreshFix())).rejects.toMatchObject({ reason: 'denied' });
    await expect(run(getFreshFix())).rejects.toMatchObject({ reason: 'blocked' });
  });

  it('does not ask again once the user blocked it', async () => {
    L.getForegroundPermissionsAsync.mockResolvedValue(denied(false));
    await expect(run(getFreshFix())).rejects.toMatchObject({ reason: 'blocked' });
    expect(L.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('gives up after the time limit without an accurate fix', async () => {
    const remove = sends(position(24.7, 46.7, 400));
    const error = await run(getFreshFix({ timeoutMs: 20_000 })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LocationError);
    expect(error).toMatchObject({ reason: 'noFix' });
    expect(remove).toHaveBeenCalled();
  });

  it('can be cancelled', async () => {
    sends();
    const controller = new AbortController();
    const pending = getFreshFix({ signal: controller.signal });
    controller.abort();
    await expect(run(pending)).rejects.toMatchObject({ reason: 'cancelled' });
  });
});
