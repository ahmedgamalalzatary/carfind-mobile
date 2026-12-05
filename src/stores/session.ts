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
  /**
   * New tokens from a refresh that started with `previousRefreshToken`. Ignored when that session is
   * no longer the current one (signed out, or another user signed in meanwhile).
   */
  replaceTokens: (previousRefreshToken: string, session: Session) => Promise<void>;
  /** Ends the session on this phone. The first notice wins when several requests fail together. */
  signOut: (notice?: string) => Promise<void>;
  /** Signs out only if the session with this refresh token is still the current one. */
  endSessionIfCurrent: (refreshToken: string, notice?: string) => Promise<void>;
  clearNotice: () => void;
};

const isExpired = (iso: string) => {
  const time = Date.parse(iso);
  return Number.isFinite(time) && time <= Date.now();
};

/**
 * Secure storage always ends up holding what the store holds. Writes run one after another, and each
 * writes the store's state at that moment, so a slow save can never bring back a signed-out session.
 */
let writes: Promise<void> = Promise.resolve();
function writeCurrent(): Promise<void> {
  writes = writes
    .catch(() => undefined)
    .then(() => {
      const { status, session } = useSession.getState();
      return status === 'signedIn' && session ? saveSession(session) : clearSession();
    });
  return writes.catch(() => undefined);
}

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
    set({ status: 'signedIn', session, notice: null });
    await writeCurrent();
  },

  replaceTokens: async (previousRefreshToken, session) => {
    const current = get();
    if (current.status !== 'signedIn' || current.session?.refreshToken !== previousRefreshToken) return;
    // The refresh reply has no email; keep the one from login.
    set({ session: { ...session, user: { ...session.user, email: session.user.email ?? current.session.user.email ?? null } } });
    await writeCurrent();
  },

  signOut: async (notice) => {
    const wasSignedOut = get().status === 'signedOut';
    set({ status: 'signedOut', session: null, notice: wasSignedOut ? get().notice : (notice ?? null) });
    await writeCurrent();
  },

  endSessionIfCurrent: async (refreshToken, notice) => {
    if (get().session?.refreshToken !== refreshToken) return;
    await get().signOut(notice);
  },

  clearNotice: () => set({ notice: null }),
}));
