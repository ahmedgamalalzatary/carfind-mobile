import * as SecureStore from 'expo-secure-store';

import { useSession } from '@/stores/session';

import { makeSession, resetSession } from '../../utils/auth';

beforeEach(resetSession);

describe('session store', () => {
  it('signs in and keeps the session in secure storage', async () => {
    await useSession.getState().signIn(makeSession());
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', session: { accessToken: 'access-0' } });

    useSession.setState({ status: 'restoring', session: null });
    await useSession.getState().restore();
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', session: { user: { fullName: 'أحمد علي' } } });
  });

  it('starts signed out when nothing is saved', async () => {
    await useSession.getState().restore();
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', session: null });
  });

  it('starts signed out when the refresh token has expired', async () => {
    await useSession.getState().signIn(makeSession({ refreshExpiresAt: '2020-01-01T00:00:00Z' }));
    useSession.setState({ status: 'restoring', session: null });
    await useSession.getState().restore();
    expect(useSession.getState().status).toBe('signedOut');
  });

  it('throws away a damaged saved session', async () => {
    await SecureStore.setItemAsync('session', '{"accessToken": 5');
    await useSession.getState().restore();
    expect(useSession.getState().status).toBe('signedOut');
    expect(await SecureStore.getItemAsync('session')).toBeNull();
  });

  it('signs out with a notice, clears storage, and keeps the first notice', async () => {
    await useSession.getState().signIn(makeSession());
    await useSession.getState().signOut('انتهت الجلسة');
    await useSession.getState().signOut('رسالة ثانية');
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', session: null, notice: 'انتهت الجلسة' });
    expect(await SecureStore.getItemAsync('session')).toBeNull();

    useSession.getState().clearNotice();
    expect(useSession.getState().notice).toBeNull();
  });

  it('replaces the tokens after a refresh, but not once signed out', async () => {
    await useSession.getState().signIn(makeSession());
    await useSession.getState().replaceTokens(makeSession({ accessToken: 'access-2' }));
    expect(useSession.getState().session?.accessToken).toBe('access-2');

    await useSession.getState().signOut();
    await useSession.getState().replaceTokens(makeSession({ accessToken: 'access-3' }));
    expect(useSession.getState().session).toBeNull();
    expect(await SecureStore.getItemAsync('session')).toBeNull();
  });
});
