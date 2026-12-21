// The location guard's screens (contract 16): progress while the GPS settles, and a dialog for each
// problem with the action that fixes it. Any screen calls `const fix = await getFix()`; null means
// the user gave up or must change a setting first.
import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, View } from 'react-native';

import { AppText, Button, Dialog, Sheet } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { getFreshFix, LOCATION_MESSAGES, LocationError, type Fix, type LocationFailure } from '@/lib/location';
import { useTheme } from '@/theme';

type GetFix = () => Promise<Fix | null>;

const LocationContext = createContext<GetFix | null>(null);

const ACTIONS: Record<Exclude<LocationFailure, 'cancelled'>, { title: string; label: string }> = {
  servicesOff: { title: 'تفعيل الموقع (GPS) مطلوب', label: 'تشغيل' },
  denied: { title: 'إذن الموقع مطلوب', label: 'السماح' },
  blocked: { title: 'إذن الموقع مرفوض', label: 'فتح الإعدادات' },
  noFix: { title: 'لا يوجد موقع دقيق', label: 'إعادة المحاولة' },
};

/** Opens the phone's switch for location services (Android shows its own dialog). */
async function turnOnServices(): Promise<boolean> {
  if (Platform.OS === 'android') {
    try {
      await Location.enableNetworkProviderAsync();
      return true;
    } catch {
      return false;
    }
  }
  await Linking.openSettings();
  return false;
}

export function LocationGuardProvider({ children }: { children: ReactNode }) {
  const { colors, spacing } = useTheme();
  const [seeking, setSeeking] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [problem, setProblem] = useState<Exclude<LocationFailure, 'cancelled'> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const answer = useRef<((choice: 'act' | 'close') => void) | null>(null);

  const ask = (reason: Exclude<LocationFailure, 'cancelled'>) =>
    new Promise<'act' | 'close'>((resolve) => {
      answer.current = resolve;
      setProblem(reason);
    });

  const inFlight = useRef<Promise<Fix | null> | null>(null);

  const acquire = useCallback(async (): Promise<Fix | null> => {
    for (;;) {
      controller.current = new AbortController();
      setAccuracy(null);
      setSeeking(true);
      try {
        return await getFreshFix({ onProgress: setAccuracy, signal: controller.current.signal });
      } catch (error) {
        const reason = error instanceof LocationError ? error.reason : 'noFix';
        if (reason === 'cancelled') return null;
        setSeeking(false);
        if ((await ask(reason)) === 'close') return null;
        if (reason === 'servicesOff' && !(await turnOnServices())) return null;
        if (reason === 'blocked') {
          await Linking.openSettings();
          return null;
        }
      } finally {
        setSeeking(false);
      }
    }
  }, []);

  /** Callers asking at the same time share one acquisition (one progress sheet, one dialog). */
  const getFix = useCallback<GetFix>(() => {
    inFlight.current ??= acquire().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [acquire]);

  const reply = (choice: 'act' | 'close') => {
    setProblem(null);
    answer.current?.(choice);
    answer.current = null;
  };

  return (
    <LocationContext.Provider value={getFix}>
      {children}
      <Sheet visible={seeking} title="تحديد الموقع" onClose={() => controller.current?.abort()}>
        <View style={{ alignItems: 'center', gap: spacing.md }} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText align="center">جارٍ تحديد موقعك بدقة…</AppText>
          <AppText color="textMuted" align="center">
            {accuracy === null ? 'ننتظر إشارة GPS.' : `الدقة الحالية ± ${formatNumber(Math.round(accuracy))} م`}
          </AppText>
          <Button label="إلغاء" variant="secondary" onPress={() => controller.current?.abort()} />
        </View>
      </Sheet>
      <Dialog
        visible={problem !== null}
        title={problem ? ACTIONS[problem].title : ''}
        message={problem ? LOCATION_MESSAGES[problem] : ''}
        mark="map-marker-off"
        confirmIcon={problem === 'noFix' ? 'refresh' : problem === 'denied' ? 'check' : 'cog-outline'}
        confirmLabel={problem ? ACTIONS[problem].label : ''}
        cancelLabel="إغلاق"
        onConfirm={() => reply('act')}
        onCancel={() => reply('close')}
      />
    </LocationContext.Provider>
  );
}

export function useLocationGuard(): GetFix {
  const getFix = useContext(LocationContext);
  if (!getFix) throw new Error('useLocationGuard must be used inside LocationGuardProvider');
  return getFix;
}
