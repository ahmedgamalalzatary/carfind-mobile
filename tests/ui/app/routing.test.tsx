import { act, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import type { Role } from '@/features/auth/types';
import { useSession } from '@/stores/session';

import { ok, routeFetch } from '../../utils/api';
import { makeSession, permissionsReply, resetSession } from '../../utils/auth';

// The real route files, run by Expo Router in memory.
const APP = 'src/app';

function server() {
  routeFetch({
    'GET /Auth/me/permissions': () => ok(permissionsReply()),
    'GET /Auth/me/group': () => ok(null),
  });
}

async function savedSession(role: Role) {
  await SecureStore.setItemAsync('session', JSON.stringify(makeSession({}, role)));
}

beforeEach(resetSession);

describe('routing by session', () => {
  it('opens login when nothing is saved', async () => {
    await renderRouter(APP);
    expect(await screen.findByRole('button', { name: 'تسجيل الدخول' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it.each([
    ['User', '/user', 'الرئيسية'],
    ['Admin', '/admin', 'لوحة المشرف'],
    ['SuperAdmin', '/super-admin', 'لوحة المشرف العام'],
  ] as const)('restores a %s session to its home', async (role, path, title) => {
    server();
    await savedSession(role);
    await renderRouter(APP);
    expect(await screen.findByText(title)).toBeOnTheScreen();
    expect(screen).toHavePathname(path);
  });

  it('goes back to login with the reason when the session ends', async () => {
    server();
    await savedSession('User');
    await renderRouter(APP);
    await screen.findByText('الرئيسية');

    await act(() => useSession.getState().signOut('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.'));
    expect(await screen.findByText('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });
});
