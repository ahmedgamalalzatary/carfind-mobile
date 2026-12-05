// Starts push for the signed-in account (contract 14): the Android channel, the token on the server
// (unless the user turned push off), and foreground messages as a toast.
import { useEffect } from 'react';

import { useToast } from '@/components/ui';
import { useSession } from '@/stores/session';

import { ensureNotificationChannel } from '../../../modules/carfind-foreground';

import { push, PUSH_CHANNEL, setPushNotifier } from '.';

export function PushRegistrar() {
  const toast = useToast();
  const userId = useSession((s) => s.session?.user.id ?? null);

  useEffect(() => {
    setPushNotifier((title, body) => toast.show([title, body].filter(Boolean).join('\n'), 'info'));
    return () => setPushNotifier(null);
  }, [toast]);

  useEffect(() => {
    if (!userId) return;
    ensureNotificationChannel(PUSH_CHANNEL.id, PUSH_CHANNEL.name);
    void push.start();
    return () => push.stop();
  }, [userId]);

  return null;
}
