import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ProfilePreview } from '@/features/account/ProfilePreview';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { useSession } from '@/stores/session';

import { ok, requestOf, routeFetch } from '../../../utils/api';
import { permissionsReply, signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

function server() {
  return routeFetch({
    'GET /Auth/me/permissions': () => ok(permissionsReply()),
    'GET /Auth/me/group': () => ok({ isInGroup: true, userRole: 'User', groupId: 'g1', groupName: 'فريق الشمال' }),
    'POST /Auth/logout': () => ok(true),
  });
}

describe('ProfilePreview', () => {
  beforeEach(() => signedInAs('User'));

  it('shows who is signed in, their group and permissions', async () => {
    server();
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);
    expect(screen.getByText('أحمد علي')).toBeOnTheScreen();
    expect(screen.getByText('باحث ميداني')).toBeOnTheScreen();
    expect(await screen.findByText('فريق الشمال')).toBeOnTheScreen();
    expect(screen.getByText('الفرز: مفعّلة')).toBeOnTheScreen();
    expect(screen.getByText(PERMISSION_INFO.canSort.explains)).toBeOnTheScreen();
    expect(screen.getByText('غير محدود (دائم)')).toBeOnTheScreen();
    expect(screen.getByText('التشييك: غير مفعّلة')).toBeOnTheScreen();
  });

  it('says so when the user has no group', async () => {
    routeFetch({
      'GET /Auth/me/permissions': () => ok(permissionsReply()),
      'GET /Auth/me/group': () => ok(null),
    });
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);
    expect(await screen.findByText('لست في مجموعة بعد')).toBeOnTheScreen();
  });

  it('logs out only after confirming, and tells the server', async () => {
    const fetchMock = server();
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);

    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إلغاء' }));
    expect(useSession.getState().status).toBe('signedIn');

    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'خروج' }));
    await waitFor(() => expect(useSession.getState().status).toBe('signedOut'));
    const logoutCall = fetchMock.mock.calls.findIndex(([url]) => url.endsWith('/Auth/logout'));
    expect(requestOf(fetchMock, logoutCall).body).toEqual({ refreshToken: 'refresh-0' });
  });

  it('logs out on the phone even when the server cannot be reached', async () => {
    routeFetch({
      'GET /Auth/me/permissions': () => ok(permissionsReply()),
      'GET /Auth/me/group': () => ok(null),
      'POST /Auth/logout': () => {
        throw new TypeError('Network request failed');
      },
    });
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'خروج' }));
    await waitFor(() => expect(useSession.getState().status).toBe('signedOut'));
  });

  it('opens change password', async () => {
    server();
    const onChangePassword = jest.fn();
    await renderWithProviders(<ProfilePreview onChangePassword={onChangePassword} />);
    await fireEvent.press(screen.getByRole('button', { name: 'تغيير كلمة المرور' }));
    expect(onChangePassword).toHaveBeenCalled();
  });
});
