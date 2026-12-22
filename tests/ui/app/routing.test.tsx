import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import type { Role } from '@/features/auth/types';
import { useSession } from '@/stores/session';

import { ok, routeFetch } from '../../utils/api';
import { makeSession, permissionsReply, resetSession } from '../../utils/auth';

// The real route files, run by Expo Router in memory.
const APP = 'src/app';

function server(permissions: Record<string, unknown> = {}) {
  return routeFetch({
    'GET /Auth/me/permissions': () => ok(permissionsReply(permissions)),
    'GET /Auth/me/group': () => ok(null),
    'POST /Auth/logout': () => ok(true),
  });
}

async function savedSession(role: Role) {
  await SecureStore.setItemAsync('session', JSON.stringify(makeSession({}, role)));
}

beforeEach(resetSession);

describe('routing by session', () => {
  it('opens login when nothing is saved', async () => {
    await renderRouter(APP);
    expect(await screen.findByRole('button', { name: 'دخول النظام' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it.each([
    ['User', '/user/sorting', 'الفرز والإحالة'],
    ['Admin', '/admin/sorting', 'الفرز والإحالة'],
    ['SuperAdmin', '/super-admin/groups', 'المجموعات'],
  ] as const)('restores a %s session to its first tab', async (role, path, title) => {
    server();
    await savedSession(role);
    await renderRouter(APP);
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0);
    expect(screen).toHavePathname(path);
  });

  it('goes back to login with the reason when the session ends', async () => {
    server();
    await savedSession('User');
    await renderRouter(APP);
    await screen.findAllByText('الفرز والإحالة');

    await act(() => useSession.getState().signOut('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.'));
    expect(await screen.findByText('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });
});

describe('the user shell', () => {
  it('hides the check tab without the permission', async () => {
    server({ canCheck: false, canRecord: true });
    await savedSession('User');
    await renderRouter(APP);

    expect(await screen.findByText('الخرائط')).toBeOnTheScreen();
    // A hidden tab may stay mounted, but never visible.
    await waitFor(() => {
      const tab = screen.queryByText('التشييك');
      if (tab) expect(tab).not.toBeVisible();
    });
    expect(screen.getByLabelText('التسجيل')).toBeOnTheScreen();
  });

  it('opens the settings over the page from the side menu', async () => {
    server();
    await savedSession('User');
    await renderRouter(APP);
    await screen.findAllByText('الفرز والإحالة');

    await fireEvent.press(screen.getByRole('button', { name: 'القائمة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إعدادات التطبيق' }));
    expect(await screen.findByRole('button', { name: 'تجربة صوت التنبيه' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/user/sorting');
  });

  it('logs out from the side menu after confirming', async () => {
    server();
    await savedSession('User');
    await renderRouter(APP);
    await screen.findAllByText('الفرز والإحالة');

    await fireEvent.press(screen.getByRole('button', { name: 'القائمة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تسجيل الخروج' }));
    expect(await screen.findByText('تأكيد تسجيل الخروج')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'تسجيل الخروج' }).at(-1)!);
    expect(await screen.findByRole('button', { name: 'دخول النظام' })).toBeOnTheScreen();
  });

  it('opens the super admin recording page from the side menu, with a way back', async () => {
    server();
    await savedSession('SuperAdmin');
    await renderRouter(APP);
    await screen.findAllByText('المجموعات');

    await fireEvent.press(screen.getByRole('button', { name: 'القائمة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'التسجيل' }));
    await waitFor(() => expect(screen).toHavePathname('/super-admin/recording'));
    await fireEvent.press(await screen.findByRole('button', { name: 'رجوع' }));
    await waitFor(() => expect(screen).toHavePathname('/super-admin/groups'));
  });

  it('shows the amber subscription banner and lets the user hide it', async () => {
    server();
    const soon = new Date(Date.now() + 2 * 86_400_000 + 60_000).toISOString();
    await SecureStore.setItemAsync(
      'session',
      JSON.stringify(makeSession({ user: { id: 'u1', fullName: 'أحمد علي', role: 'User', subscriptionExpiresAt: soon } })),
    );
    await renderRouter(APP);
    expect(await screen.findByText(/اشتراكك ينتهي خلال يومان/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إخفاء التنبيه' }));
    expect(screen.queryByText(/اشتراكك ينتهي خلال/)).toBeNull();
  });

  it('shows the red banner, without hiding, once the subscription has ended', async () => {
    server();
    await SecureStore.setItemAsync(
      'session',
      JSON.stringify(
        makeSession({ user: { id: 'u1', fullName: 'أحمد علي', role: 'User', subscriptionExpiresAt: '2026-01-01T00:00:00Z' } }),
      ),
    );
    await renderRouter(APP);
    expect(await screen.findByText('اشتراكك منتهي. تواصل مع الأدمن للتجديد.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'إخفاء التنبيه' })).toBeNull();
  });
});
