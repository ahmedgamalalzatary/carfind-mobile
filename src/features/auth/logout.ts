// Logout (contract 3): tell the server, then clear the phone. The phone is cleared even when the
// server cannot be reached. The push token is removed from the server first.
import { api } from '@/api';
import { push } from '@/features/push';
import { useSession } from '@/stores/session';

import { logoutRequest } from './api';

export async function logout(): Promise<void> {
  const session = useSession.getState().session;
  if (session) {
    // While still signed in: the server stops pushing to this phone.
    await push.signOut().catch(() => undefined);
    try {
      await logoutRequest(api(), session.refreshToken);
    } catch {
      // The refresh token dies on its own; the user is never stuck signed in.
    }
  }
  await useSession.getState().signOut();
}
