// Gets new tokens when the access token has expired (contract 3). The API client calls this once for
// all requests that hit a 401 together.
// - New tokens: saved, and the requests are repeated.
// - The server refuses (token used or expired, account disabled, other phone): back to login, with
//   the reason.
// - No answer (offline, timeout, 5xx): throws, and the session is kept for the next try.
import type { ApiClient } from '@/api/client';
import { MESSAGES, toApiError } from '@/api/errors';
import { useSession } from '@/stores/session';

import { refreshRequest } from './api';
import { deviceIdentity } from './device';
import { describeAuthError } from './errors';

export async function refreshSession(client: ApiClient): Promise<boolean> {
  const session = useSession.getState().session;
  if (!session) return false;

  try {
    const { id } = await deviceIdentity();
    const next = await refreshRequest(client, session.refreshToken, id);
    await useSession.getState().replaceTokens(session.refreshToken, next);
    return useSession.getState().session?.refreshToken === next.refreshToken;
  } catch (error) {
    const apiError = toApiError(error);
    const refused = apiError.kind === 'http' && apiError.status !== null && apiError.status < 500;
    if (!refused) throw apiError;
    const problem = describeAuthError(apiError);
    // Only the session this refresh was for: another user may have signed in meanwhile.
    await useSession
      .getState()
      .endSessionIfCurrent(session.refreshToken, problem.kind === 'other' ? MESSAGES.sessionExpired : problem.message);
    return false;
  }
}
