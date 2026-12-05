import { api } from '@/api';
import { createApiClient } from '@/api/client';
import { MESSAGES } from '@/api/errors';
import { AUTH_MESSAGES } from '@/features/auth/errors';
import { refreshSession } from '@/features/auth/refresh';
import { useSession } from '@/stores/session';

import { fail, mockFetch, ok, requestOf, routeFetch } from '../../../utils/api';
import { loginReply, makeSession, resetSession } from '../../../utils/auth';

const plainClient = () => createApiClient({ baseUrl: 'https://api.test/api', getAccessToken: () => null });

beforeEach(async () => {
  resetSession();
  await useSession.getState().signIn(makeSession());
});

describe('refreshSession', () => {
  it('stores the new tokens and says the request may be repeated', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(loginReply()));
    await expect(refreshSession(plainClient())).resolves.toBe(true);
    expect(requestOf(fetchMock).body).toMatchObject({ refreshToken: 'refresh-0' });
    expect(useSession.getState().session?.accessToken).toBe('access-1');
  });

  it('signs out with the session-expired notice when the server refuses the token', async () => {
    mockFetch().mockResolvedValue(fail(401, 'الجلسة انتهت، سجّل دخول تاني.'));
    await expect(refreshSession(plainClient())).resolves.toBe(false);
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', notice: MESSAGES.sessionExpired });
  });

  it('signs out with the reason when the account was disabled', async () => {
    mockFetch().mockResolvedValue(fail(403, 'الحساب موقوف. تواصل مع الأدمن.'));
    await expect(refreshSession(plainClient())).resolves.toBe(false);
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', notice: AUTH_MESSAGES.disabled });
  });

  it('keeps the session when the server cannot be reached', async () => {
    mockFetch().mockRejectedValue(new TypeError('Network request failed'));
    await expect(refreshSession(plainClient())).rejects.toMatchObject({ kind: 'network' });
    expect(useSession.getState().status).toBe('signedIn');
  });

  it('keeps the session on a temporary server error', async () => {
    mockFetch().mockResolvedValue(fail(503, 'down'));
    await expect(refreshSession(plainClient())).rejects.toMatchObject({ status: 503 });
    expect(useSession.getState().status).toBe('signedIn');
  });
});

describe('the app client with the session', () => {
  it('refreshes on a 401 and repeats the request with the new token', async () => {
    let calls = 0;
    const fetchMock = routeFetch({
      'GET /Auth/me/group': ({ headers }) => {
        calls += 1;
        return headers.get('Authorization') === 'Bearer access-1' ? ok(null) : fail(401, 'Unauthorized');
      },
      'POST /Auth/refresh': () => ok(loginReply()),
    });
    await expect(api().get('/Auth/me/group')).resolves.toBeNull();
    expect(calls).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('signs out when the repeated request is still refused', async () => {
    routeFetch({
      'GET /Auth/me/group': () => fail(401, 'Unauthorized'),
      'POST /Auth/refresh': () => ok(loginReply()),
    });
    await expect(api().get('/Auth/me/group')).rejects.toMatchObject({ status: 401 });
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', notice: MESSAGES.sessionExpired });
  });
});
