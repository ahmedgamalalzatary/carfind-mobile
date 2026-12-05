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
    await useSession.getState().replaceTokens('refresh-0', makeSession({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
    expect(useSession.getState().session?.accessToken).toBe('access-2');

    await useSession.getState().signOut();
    await useSession.getState().replaceTokens('refresh-2', makeSession({ accessToken: 'access-3' }));
    expect(useSession.getState().session).toBeNull();
    expect(await SecureStore.getItemAsync('session')).toBeNull();
  });

  it('keeps the login email across a refresh (the refresh reply has none)', async () => {
    const signedIn = makeSession();
    await useSession.getState().signIn({ ...signedIn, user: { ...signedIn.user, email: 'a@b.com' } });
    await useSession.getState().replaceTokens('refresh-0', makeSession({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
    expect(useSession.getState().session?.user.email).toBe('a@b.com');
  });

  it("never lets a late refresh for user A replace user B's session", async () => {
    await useSession.getState().signIn(makeSession({ refreshToken: 'refresh-A' }));
    await useSession.getState().signOut();
    await useSession.getState().signIn(makeSession({ refreshToken: 'refresh-B', accessToken: 'access-B' }));

    await useSession.getState().replaceTokens('refresh-A', makeSession({ refreshToken: 'refresh-A2', accessToken: 'access-A2' }));
    expect(useSession.getState().session?.accessToken).toBe('access-B');
    expect(JSON.parse((await SecureStore.getItemAsync('session'))!).accessToken).toBe('access-B');
  });

  it("never lets a late refusal for user A sign user B out", async () => {
    await useSession.getState().signIn(makeSession({ refreshToken: 'refresh-B' }));
    await useSession.getState().endSessionIfCurrent('refresh-A', 'انتهت الجلسة');
    expect(useSession.getState().status).toBe('signedIn');
    await useSession.getState().endSessionIfCurrent('refresh-B', 'انتهت الجلسة');
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', notice: 'انتهت الجلسة' });
  });

  it('never brings back a session whose save finished after the sign-out', async () => {
    // The first save is slow: it starts, the user signs out, and only then does it land.
    const realSave = jest.mocked(SecureStore.setItemAsync).getMockImplementation()!;
    let releaseSave: () => void = () => undefined;
    let saveStarted: () => void = () => undefined;
    const started = new Promise<void>((resolve) => (saveStarted = resolve));
    jest.mocked(SecureStore.setItemAsync).mockImplementationOnce(
      (key, value, options) =>
        new Promise<void>((resolve) => {
          releaseSave = () => void realSave(key, value, options).then(resolve);
          saveStarted();
        }),
    );
    const signingIn = useSession.getState().signIn(makeSession());
    await started;
    const signingOut = useSession.getState().signOut();
    releaseSave();
    await Promise.all([signingIn, signingOut]);

    resetSession();
    await useSession.getState().restore();
    expect(useSession.getState().status).toBe('signedOut');
  });

  it('throws away a saved session missing a field the app needs', async () => {
    const { user, ...rest } = makeSession();
    await SecureStore.setItemAsync('session', JSON.stringify({ ...rest, user: { id: user.id, role: user.role } }));
    await useSession.getState().restore();
    expect(useSession.getState().status).toBe('signedOut');
  });
});
