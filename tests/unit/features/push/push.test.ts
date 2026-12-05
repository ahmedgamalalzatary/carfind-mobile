import { PushManager, type PushDeps } from '@/features/push/push';

function deps(overrides: Partial<PushDeps['messaging']> = {}) {
  let enabled = true;
  let token: string | null = null;
  const handlers: { message?: (m: { title?: string; body?: string }) => void; refresh?: (t: string) => void } = {};
  const d: PushDeps = {
    messaging: {
      available: () => true,
      requestPermission: jest.fn(async () => true),
      getToken: jest.fn(async () => 'tok-1'),
      onTokenRefresh: (cb) => {
        handlers.refresh = cb;
        return () => undefined;
      },
      onMessage: (cb) => {
        handlers.message = cb;
        return () => undefined;
      },
      ...overrides,
    },
    register: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined),
    prefs: {
      enabled: () => enabled,
      setEnabled: (v) => {
        enabled = v;
      },
      token: () => token,
      setToken: (t) => {
        token = t;
      },
    },
    notify: jest.fn(),
  };
  return { d, handlers, state: () => ({ enabled, token }) };
}

describe('PushManager', () => {
  it('registers the token on start when push is on, and shows foreground messages', async () => {
    const { d, handlers, state } = deps();
    const push = new PushManager(d);
    await push.start();
    expect(d.register).toHaveBeenCalledWith('tok-1');
    expect(state().token).toBe('tok-1');

    handlers.message!({ title: 'تذكير', body: 'اشتراكك ينتهي غداً' });
    expect(d.notify).toHaveBeenCalledWith('تذكير', 'اشتراكك ينتهي غداً');

    handlers.refresh!('tok-2');
    await Promise.resolve();
    expect(d.register).toHaveBeenLastCalledWith('tok-2');
  });

  it('respects a previous "off" on start', async () => {
    const { d } = deps();
    d.prefs.setEnabled(false);
    await new PushManager(d).start();
    expect(d.messaging.requestPermission).not.toHaveBeenCalled();
    expect(d.register).not.toHaveBeenCalled();
  });

  it('turns off by removing the token from the server, and on again', async () => {
    const { d, state } = deps();
    const push = new PushManager(d);
    await push.start();
    await push.disable();
    expect(d.remove).toHaveBeenCalledWith('tok-1');
    expect(state()).toEqual({ enabled: false, token: null });

    expect(await push.enable()).toBe('on');
    expect(state()).toEqual({ enabled: true, token: 'tok-1' });
  });

  it('stays off when the permission is refused, and never throws', async () => {
    const { d, state } = deps({ requestPermission: jest.fn(async () => false) });
    d.prefs.setEnabled(false);
    const push = new PushManager(d);
    expect(await push.enable()).toBe('denied');
    expect(state().enabled).toBe(false);

    const failing = deps({ getToken: jest.fn(async () => Promise.reject(new Error('no play services'))) });
    expect(await new PushManager(failing.d).enable()).toBe('failed');
  });

  it('says unavailable without Firebase, and removes the token on logout', async () => {
    const { d } = deps({ available: () => false });
    expect(await new PushManager(d).enable()).toBe('unavailable');

    const signedIn = deps();
    const push = new PushManager(signedIn.d);
    await push.start();
    await push.signOut();
    expect(signedIn.d.remove).toHaveBeenCalledWith('tok-1');
    expect(signedIn.state()).toEqual({ enabled: true, token: null });
  });
});
