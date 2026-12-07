// No internet (contract 4): a banner with tips and a retry, a toast when the connection returns, and
// TanStack Query pauses requests while offline.
import NetInfo, { useNetInfo, type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { Banner, useToast } from '@/components/ui';

export const OFFLINE_TIPS = [
  'تأكد أن الواي فاي أو بيانات الهاتف تعمل.',
  'أوقف وضع الطيران.',
  'انتقل إلى مكان فيه تغطية أفضل.',
];

/** Unknown counts as online: only a clear "no" shows the banner. */
export function isOffline(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>): boolean {
  return state.isConnected === false || state.isInternetReachable === false;
}

/** Lets TanStack Query wait for the connection instead of failing. Returns the cleanup. */
export function connectOnlineManager(): () => void {
  onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(!isOffline(state))));
  return () => onlineManager.setEventListener(() => undefined);
}

export function useIsOffline(): boolean {
  return isOffline(useNetInfo());
}

export function OfflineBanner() {
  const offline = useIsOffline();
  if (!offline) return null;
  return (
    <Banner
      flush
      tone="danger"
      message="لا يوجد اتصال بالإنترنت."
      details={OFFLINE_TIPS}
      action={{ label: 'إعادة المحاولة', onPress: () => void NetInfo.refresh() }}
    />
  );
}

/** Says so once when the connection comes back. */
export function ConnectionWatcher() {
  const offline = useIsOffline();
  const toast = useToast();
  const wasOffline = useRef(false);
  useEffect(() => {
    if (offline) wasOffline.current = true;
    else if (wasOffline.current) {
      wasOffline.current = false;
      toast.show('عاد الاتصال بالإنترنت.', 'success');
    }
  }, [offline, toast]);
  return null;
}
