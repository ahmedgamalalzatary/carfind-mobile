import { createApiClient } from '@/api/client';
import {
  changePassword,
  fetchMyGroup,
  fetchPermissions,
  loginRequest,
  logoutRequest,
  refreshRequest,
} from '@/features/auth/api';

import { fail, jsonResponse, mockFetch, ok, requestOf } from '../../../utils/api';
import { loginReply } from '../../../utils/auth';

const client = () => createApiClient({ baseUrl: 'https://api.test/api', getAccessToken: () => 'token' });

describe('loginRequest', () => {
  it('sends the email, password and device without a token, and returns the session', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(loginReply()));
    const session = await loginRequest(client(), {
      email: ' a@b.com ',
      password: 'secret',
      deviceId: 'android-a1b2c3d4e5f60718',
      deviceName: 'Pixel',
    });

    const sent = requestOf(fetchMock);
    expect(sent.method).toBe('POST');
    expect(sent.path).toBe('/Auth/login');
    expect(sent.headers.get('Authorization')).toBeNull();
    expect(sent.body).toEqual({ email: 'a@b.com', password: 'secret', deviceId: 'android-a1b2c3d4e5f60718', deviceName: 'Pixel' });
    expect(session).toEqual({
      accessToken: 'access-1',
      accessExpiresAt: '2026-12-05T12:00:00Z',
      refreshToken: 'refresh-1',
      refreshExpiresAt: '2027-01-04T12:00:00Z',
      user: { id: 'u1', fullName: 'أحمد علي', role: 'User', subscriptionExpiresAt: null, email: 'a@b.com' },
    });
  });

  it('fails on HTTP 200 when the server says success: false (how login reports its errors)', async () => {
    mockFetch().mockResolvedValue(
      jsonResponse(200, { success: false, message: 'الحساب موقوف. تواصل مع الأدمن.', data: null, statusCode: 403 }),
    );
    await expect(loginRequest(client(), { email: 'a@b.com', password: 'x', deviceId: 'd'.repeat(16), deviceName: null })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('refuses a reply with a role the app does not know', async () => {
    mockFetch().mockResolvedValue(ok(loginReply('Guest')));
    await expect(loginRequest(client(), { email: 'a@b.com', password: 'x', deviceId: 'd'.repeat(16), deviceName: null })).rejects.toMatchObject({
      kind: 'unknown',
    });
  });
});

describe('refreshRequest and logoutRequest', () => {
  it('trades the refresh token and device id for new tokens', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(loginReply()));
    const session = await refreshRequest(client(), 'refresh-0', 'android-a1b2c3d4e5f60718');
    const sent = requestOf(fetchMock);
    expect(sent.path).toBe('/Auth/refresh');
    expect(sent.headers.get('Authorization')).toBeNull();
    expect(sent.body).toEqual({ refreshToken: 'refresh-0', deviceId: 'android-a1b2c3d4e5f60718' });
    expect(session.refreshToken).toBe('refresh-1');
  });

  it('logs out with the refresh token', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(true));
    await logoutRequest(client(), 'refresh-0');
    expect(requestOf(fetchMock)).toMatchObject({ method: 'POST', path: '/Auth/logout', body: { refreshToken: 'refresh-0' } });
  });
});

describe('me', () => {
  it('reads the permissions', async () => {
    mockFetch().mockResolvedValue(
      ok({
        role: 'User',
        canManageCheckFiles: false,
        canUploadDataFiles: true,
        canSort: false,
        canRecord: true,
        canCheck: false,
        sortableDataFileIds: ['f1'],
      }),
    );
    await expect(fetchPermissions(client())).resolves.toEqual({
      role: 'User',
      canManageCheckFiles: false,
      canUploadDataFiles: true,
      canSort: false,
      canRecord: true,
      canCheck: false,
      sortableDataFileIds: ['f1'],
    });
  });

  it('reads my group, and no group as null', async () => {
    mockFetch()
      .mockResolvedValueOnce(ok({ isInGroup: true, userRole: 'User', groupId: 'g1', groupName: 'فريق الشمال' }))
      .mockResolvedValueOnce(ok(null));
    await expect(fetchMyGroup(client())).resolves.toEqual({ groupId: 'g1', groupName: 'فريق الشمال' });
    await expect(fetchMyGroup(client())).resolves.toBeNull();
  });

  it('changes the password', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(true, 'تم تغيير الباسورد.'));
    await changePassword(client(), { currentPassword: 'old-pass', newPassword: 'new-pass-1' });
    expect(requestOf(fetchMock)).toMatchObject({
      method: 'POST',
      path: '/Auth/change-password',
      body: { currentPassword: 'old-pass', newPassword: 'new-pass-1' },
    });
  });

  it('passes the server message on a wrong current password', async () => {
    mockFetch().mockResolvedValue(fail(400, 'الباسورد الحالي غلط.'));
    await expect(changePassword(client(), { currentPassword: 'x', newPassword: 'new-pass-1' })).rejects.toMatchObject({
      status: 400,
      message: 'الباسورد الحالي غلط.',
    });
  });
});
