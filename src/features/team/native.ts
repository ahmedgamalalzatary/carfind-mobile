// The real pieces behind MemberLocationResponder: the hub and one quiet location reading.
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import * as Location from 'expo-location';

import { api } from '@/api';
import { serverConfig } from '@/config/env';
import { fetchPermissions } from '@/features/auth/api';
import { getFreshFix } from '@/lib/location';
import { useSession } from '@/stores/session';

import type { LocationHub } from './responder';

export function createLocationHub(): LocationHub {
  return new HubConnectionBuilder()
    .withUrl(`${serverConfig().hubsBaseUrl}/member-location`, {
      // An authenticated request first, so an expired access token is refreshed before the hub uses it.
      accessTokenFactory: async () => {
        await fetchPermissions(api()).catch(() => undefined);
        return useSession.getState().session?.accessToken ?? '';
      },
    })
    .withAutomaticReconnect([0, 2_000, 10_000, 30_000])
    .configureLogging(LogLevel.None)
    .build() as unknown as LocationHub;
}

/**
 * One reading without asking anything: only when location permission is already granted and
 * location is on. The admin waits about 8 s, so a fresh fix gets 6 s, then the last known one.
 */
export async function quietLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
  if (!(await Location.hasServicesEnabledAsync())) return null;
  try {
    const fix = await getFreshFix({ timeoutMs: 6_000, maxAccuracyM: 100, maxAgeMs: 60_000 });
    return { latitude: fix.latitude, longitude: fix.longitude };
  } catch {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000 }).catch(() => null);
    return last ? { latitude: last.coords.latitude, longitude: last.coords.longitude } : null;
  }
}
