// The app's API client. Phase 1 plugs in the session: the access token, the refresh call and the
// sign-out on a dead session; until then requests go out without a token.
import { serverConfig } from '@/config/env';

import { createApiClient, type ApiClient } from './client';
import { nativeTransfers } from './transfers';

let client: ApiClient | null = null;

export function api(): ApiClient {
  client ??= createApiClient({
    baseUrl: serverConfig().apiBaseUrl,
    getAccessToken: () => null,
    transfers: nativeTransfers,
  });
  return client;
}

export { ApiError, MESSAGES } from './errors';
export type { ApiClient } from './client';
