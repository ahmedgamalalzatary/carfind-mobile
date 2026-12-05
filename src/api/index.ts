// The app's API client, tied to the session: it sends the access token, refreshes it on a 401
// (features/auth/refresh.ts) and signs the user out when the session is over.
import { serverConfig } from '@/config/env';
import { refreshSession } from '@/features/auth/refresh';
import { useSession } from '@/stores/session';

import { createApiClient, type ApiClient } from './client';
import { MESSAGES } from './errors';
import { nativeTransfers } from './transfers';

let client: ApiClient | null = null;

export function api(): ApiClient {
  if (!client) {
    const created = createApiClient({
      baseUrl: serverConfig().apiBaseUrl,
      getAccessToken: () => useSession.getState().session?.accessToken,
      refreshSession: () => refreshSession(created),
      onUnauthorized: () => void useSession.getState().signOut(MESSAGES.sessionExpired),
      transfers: nativeTransfers,
    });
    client = created;
  }
  return client;
}

export { ApiError, MESSAGES } from './errors';
export type { ApiClient } from './client';
