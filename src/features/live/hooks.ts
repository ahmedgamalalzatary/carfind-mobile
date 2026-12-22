import { useNetInfo } from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { serverConfig } from '@/config/env';

import { connectionLabel, pingQuality, type PingLevel } from './rules';

export type GpsState = 'checking' | 'ready' | 'servicesOff' | 'noPermission' | 'blocked';

async function readGps(): Promise<GpsState> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) return 'servicesOff';
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.granted) return 'ready';
    return permission.canAskAgain ? 'noPermission' : 'blocked';
  } catch {
    return 'servicesOff';
  }
}

/**
 * Whether live check may start (contract 5: GPS on and permission granted). Read again every few
 * seconds and when the app comes back, since the user fixes it in the phone's settings.
 */
export function useGpsReady() {
  const query = useQuery({
    queryKey: ['gps-ready'],
    queryFn: readGps,
    refetchInterval: 4_000,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
    retry: false,
  });
  const state: GpsState = query.data ?? 'checking';
  const { refetch } = query;

  /** "تشغيل": asks for the permission, opens the GPS switch, or the app settings. */
  const fix = useCallback(async () => {
    if (state === 'noPermission') await Location.requestForegroundPermissionsAsync();
    else if (state === 'servicesOff' && Platform.OS === 'android') await Location.enableNetworkProviderAsync().catch(() => undefined);
    else await Linking.openSettings();
    await refetch();
  }, [state, refetch]);

  return { state, fix };
}

const PING_EVERY_MS = 5_000;
const PING_TIMEOUT_MS = 4_000;

/** One round trip to the server; null when it does not answer in time. */
async function ping(): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  const started = Date.now();
  try {
    await fetch(serverConfig().origin, { method: 'HEAD', signal: controller.signal, cache: 'no-store' });
    return Date.now() - started;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type NetworkQuality = { type: string; level: PingLevel; label: string; ms: number | null | undefined };

/** The network pill (contract 5): connection type and the server's ping, every 5 s while active. */
export function useNetworkQuality(active: boolean): NetworkQuality {
  const net = useNetInfo();
  const [ms, setMs] = useState<number | null>();

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const run = async () => {
      const result = await ping();
      if (!cancelled) setMs(result);
    };
    void run();
    const timer = setInterval(() => void run(), PING_EVERY_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);

  const type = connectionLabel({ type: net.type, isConnected: net.isConnected, details: net.details as never });
  const quality = pingQuality(net.isConnected === false ? null : ms);
  return { type, ms, ...quality };
}
