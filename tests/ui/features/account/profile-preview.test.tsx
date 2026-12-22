import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ProfilePreview } from '@/features/account/ProfilePreview';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { useLiveStore } from '@/features/live/store';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';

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
    expect(screen.getByLabelText(new RegExp(`^${PERMISSION_INFO.canSort.name}: مفعّلة`))).toBeOnTheScreen();
    expect(screen.getByText(PERMISSION_INFO.canSort.on)).toBeOnTheScreen();
    expect(screen.getByText('غير محدود (دائم)')).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp(`^${PERMISSION_INFO.canCheck.name}: غير مفعّلة`))).toBeOnTheScreen();
    expect(screen.getByText(PERMISSION_INFO.canCheck.off)).toBeOnTheScreen();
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

    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج من الحساب' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إلغاء' }));
    expect(useSession.getState().status).toBe('signedIn');

    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج من الحساب' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تسجيل الخروج' }));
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
    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج من الحساب' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تسجيل الخروج' }));
    await waitFor(() => expect(useSession.getState().status).toBe('signedOut'));
  });

  it('shows the login email, the time left, and the wanted plates of the current live session', async () => {
    server();
    const s = useSession.getState().session!;
    const inTenDays = new Date(Date.now() + 10 * 86_400_000 + 3_600_000).toISOString();
    useSession.setState({ session: { ...s, user: { ...s.user, email: 'ahmed@x.com', subscriptionExpiresAt: inTenDays } } });
    useLiveStore.setState({
      ownerId: 'u1',
      plates: [
        { id: 1, normalizedPlate: 'ابج1234', vehicleType: 'كامري', isMatched: true, locationLink: null, checkedAt: '2026-12-05T10:00:00Z', bankName: 'الراجحي', vehicleTypeInCheckFile: null },
        { id: 2, normalizedPlate: 'سصع99', vehicleType: null, isMatched: false, locationLink: null, checkedAt: '2026-12-05T10:01:00Z', bankName: null, vehicleTypeInCheckFile: null },
      ],
    });
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);
    expect(screen.getByText('ahmed@x.com')).toBeOnTheScreen();
    expect(screen.getByText(/متبقٍ 10 أيام/)).toBeOnTheScreen();
    expect(screen.getByText('ا ب ج 1234')).toBeOnTheScreen();
    expect(screen.getByText(/الراجحي/)).toBeOnTheScreen();
    expect(screen.queryByText('س ص ع 99')).toBeNull();
  });

  it('keeps the plates of whoever used this phone before to themselves', async () => {
    server();
    useLiveStore.setState({
      ownerId: 'someone-else',
      plates: [
        { id: 1, normalizedPlate: 'ابج1234', vehicleType: null, isMatched: true, locationLink: null, checkedAt: '2026-12-05T10:00:00Z', bankName: null, vehicleTypeInCheckFile: null },
      ],
    });
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);
    expect(screen.queryByText('ا ب ج 1234')).toBeNull();
    expect(screen.getByText('سجل الرصد والمطابقات (0)')).toBeOnTheScreen();
  });

  it('removes the push token from the server before logging out', async () => {
    const fetchMock = routeFetch({
      'GET /Auth/me/permissions': () => ok(permissionsReply()),
      'GET /Auth/me/group': () => ok(null),
      'POST /Notifications/device-token/remove': () => ok(true),
      'POST /Auth/logout': () => ok(true),
    });
    useSettings.setState({ pushToken: 'fcm-1' });
    await renderWithProviders(<ProfilePreview onChangePassword={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'تسجيل الخروج من الحساب' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تسجيل الخروج' }));
    await waitFor(() => expect(useSession.getState().status).toBe('signedOut'));
    const paths = fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i).path);
    expect(paths.indexOf('/Notifications/device-token/remove')).toBeLessThan(paths.indexOf('/Auth/logout'));
    expect(requestOf(fetchMock, paths.indexOf('/Notifications/device-token/remove')).body).toEqual({ token: 'fcm-1' });
    expect(useSettings.getState().pushToken).toBeNull();
  });

  it('opens change password', async () => {
    server();
    const onChangePassword = jest.fn();
    await renderWithProviders(<ProfilePreview onChangePassword={onChangePassword} />);
    await fireEvent.press(screen.getByRole('button', { name: 'تغيير كلمة المرور' }));
    expect(onChangePassword).toHaveBeenCalled();
  });
});
