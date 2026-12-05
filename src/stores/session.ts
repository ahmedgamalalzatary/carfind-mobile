// Who is signed in. The tokens are kept in secure storage (features/auth/storage.ts); this store
// holds them in memory for the API client and drives the navigation (contract 3).
import { create } from 'zustand';

import { clearSession, loadSession, saveSession } from '@/features/auth/storage';
import type { Session } from '@/features/auth/types';

export type SessionStatus = 'restoring' | 'signedIn' | 'signedOut';

type SessionState = {
  status: SessionStatus;
  session: Session | null;
  /** Why the user was sent back to login (expired session, disabled account), shown there once. */
  notice: string | null;
  restore: () => Promise<void>;
  signIn: (session: Session) => Promise<void>;
  /** New tokens from a refresh; ignored once the user has signed out meanwhile. */
  replaceTokens: (session: Session) => Promise<void>;
  /** Ends the session on this phone. The first notice wins when several requests fail together. */
  signOut: (notice?: string) => Promise<void>;
  clearNotice: () => void;
};

const isExpired = (iso: string) => {
  const time = Date.parse(iso);
  return Number.isFinite(time) && time <= Date.now();
};

export const useSession = create<SessionState>()((set, get) => ({
  status: 'restoring',
  session: null,
  notice: null,

  restore: async () => {
    let session: Session | null = null;
    try {
      session = await loadSession();
    } catch {
      session = null;
    }
    if (session && isExpired(session.refreshExpiresAt)) {
      session = null;
      await clearSession().catch(() => undefined);
    }
    set({ status: session ? 'signedIn' : 'signedOut', session });
  },

  signIn: async (session) => {
    await saveSession(session);
    set({ status: 'signedIn', session, notice: null });
  },

  replaceTokens: async (session) => {
    if (get().status !== 'signedIn') return;
    set({ session });
    await saveSession(session);
  },

  signOut: async (notice) => {
    const wasSignedOut = get().status === 'signedOut';
    set({ status: 'signedOut', session: null, notice: wasSignedOut ? get().notice : (notice ?? null) });
    await clearSession().catch(() => undefined);
  },

  clearNotice: () => set({ notice: null }),
}));
