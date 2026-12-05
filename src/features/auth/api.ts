// The backend's auth endpoints (Bank.API AuthController), typed for the app.
import type { ApiClient } from '@/api/client';
import { ApiError, MESSAGES } from '@/api/errors';

import { isRole, type MyGroup, type Permissions, type Session } from './types';

type LoginResponse = {
  accessToken: string;
  expireAt: string;
  refreshToken: string;
  refreshTokenExpireAt: string;
  userLogin: { id: string; fullName: string; role: string; subscriptionExpiresAt: string | null };
};

type MyGroupResponse = { isInGroup: boolean; groupId: string | null; groupName: string | null } | null;

function toSession(reply: LoginResponse): Session {
  const user = reply?.userLogin;
  if (!reply?.accessToken || !reply.refreshToken || !user || !isRole(user.role)) {
    throw new ApiError({ kind: 'unknown', message: MESSAGES.unknown });
  }
  return {
    accessToken: reply.accessToken,
    accessExpiresAt: reply.expireAt,
    refreshToken: reply.refreshToken,
    refreshExpiresAt: reply.refreshTokenExpireAt,
    user: {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      subscriptionExpiresAt: user.subscriptionExpiresAt ?? null,
    },
  };
}

export type LoginInput = { email: string; password: string; deviceId: string; deviceName: string | null };

export async function loginRequest(client: ApiClient, input: LoginInput): Promise<Session> {
  const reply = await client.post<LoginResponse>(
    '/Auth/login',
    { email: input.email.trim(), password: input.password, deviceId: input.deviceId, deviceName: input.deviceName },
    { auth: false },
  );
  const session = toSession(reply);
  return { ...session, user: { ...session.user, email: input.email.trim() } };
}

export async function refreshRequest(client: ApiClient, refreshToken: string, deviceId: string): Promise<Session> {
  const reply = await client.post<LoginResponse>('/Auth/refresh', { refreshToken, deviceId }, { auth: false });
  return toSession(reply);
}

/** Ends the session on the server. Short timeout: logging out never waits long on the network. */
export async function logoutRequest(client: ApiClient, refreshToken: string): Promise<void> {
  await client.post('/Auth/logout', { refreshToken }, { auth: false, timeoutMs: 8_000 });
}

export function fetchPermissions(client: ApiClient, signal?: AbortSignal): Promise<Permissions> {
  return client.get<Permissions>('/Auth/me/permissions', { signal });
}

export async function fetchMyGroup(client: ApiClient, signal?: AbortSignal): Promise<MyGroup | null> {
  const reply = await client.get<MyGroupResponse>('/Auth/me/group', { signal });
  if (!reply?.groupId || !reply.groupName) return null;
  return { groupId: reply.groupId, groupName: reply.groupName };
}

export async function changePassword(
  client: ApiClient,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  await client.post('/Auth/change-password', input);
}
