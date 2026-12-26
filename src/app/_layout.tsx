import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { I18nManager } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfirmProvider, ToastProvider } from '@/components/ui';
import { SplashView } from '@/features/auth/Brand';
import { connectOnlineManager } from '@/features/network/network';
import { OfflineGate } from '@/features/network/OfflineScreen';
import { connectAppFocus, createQueryClient } from '@/lib/query';
import { useSession } from '@/stores/session';
import { ThemeProvider, useTheme } from '@/theme';

// Arabic only: right-to-left everywhere. Builds force it natively (expo-localization plugin); this
// covers Expo Go and the very first start, and takes effect from the next launch.
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

void SplashScreen.preventAutoHideAsync();

/** Signed-in screens and login are never reachable from the wrong side (contract 3). */
function Navigation({ queryClient }: { queryClient: QueryClient }) {
  const { colors, scheme } = useTheme();
  const status = useSession((s) => s.status);

  // A new session never sees the previous user's data.
  useEffect(() => {
    if (status === 'signedOut') queryClient.clear();
  }, [status, queryClient]);

  if (status === 'restoring') return <SplashView />;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic: require('../../assets/fonts/IBMPlexSansArabic-Regular.ttf'),
    'IBMPlexSansArabic-Medium': require('../../assets/fonts/IBMPlexSansArabic-Medium.ttf'),
    'IBMPlexSansArabic-SemiBold': require('../../assets/fonts/IBMPlexSansArabic-SemiBold.ttf'),
    'IBMPlexSansArabic-Bold': require('../../assets/fonts/IBMPlexSansArabic-Bold.ttf'),
  });
  const [queryClient] = useState(createQueryClient);
  const restore = useSession((s) => s.restore);
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    void restore();
    const disconnectFocus = connectAppFocus();
    const disconnectOnline = connectOnlineManager();
    return () => {
      disconnectFocus();
      disconnectOnline();
    };
  }, [restore]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <ConfirmProvider>
              <Navigation queryClient={queryClient} />
              <OfflineGate />
            </ConfirmProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
