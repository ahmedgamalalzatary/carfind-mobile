// Logout (contract 3): tell the server, then clear the phone. The phone is cleared even when the
// server cannot be reached. Removing the push token comes with push notifications (phase 14).
import { api } from '@/api';
import { useSession } from '@/stores/session';

import { logoutRequest } from './api';

export async function logout(): Promise<void> {
  const session = useSession.getState().session;
  if (session) {
    try {
      await logoutRequest(api(), session.refreshToken);
    } catch {
      // The refresh token dies on its own; the user is never stuck signed in.
    }
  }
  await useSession.getState().signOut();
}
