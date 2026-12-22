// The backend's super admin endpoints: SuperAdminAdminsController, SuperAdminUsersController,
// SuperAdminGroupsController, SuperAdminFilesController, and the broadcast of NotificationsController.
import type { ApiClient } from '@/api/client';

import type { AdminRow, Broadcast, DeleteResult, GroupRow, ScopeFiles, TransferResult, UserPermissions, UserRow } from './rules';

type Page<T> = { items: T[]; totalCount: number };

/** The server's largest page. */
const PAGE = 100;

/**
 * Every row of a list, page by page. The lists have no server filters or counts besides search, so
 * the screens filter and count the whole list (a back office of hundreds of rows, not millions).
 */
async function all<T>(client: ApiClient, path: string, signal?: AbortSignal, query: Record<string, string> = {}): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const reply = await client.get<Page<T>>(path, { query: { ...query, pageNumber: page, pageSize: PAGE }, signal });
    rows.push(...reply.items);
    if (!reply.items.length || rows.length >= reply.totalCount) return rows;
  }
}

const ADMINS = '/super-admin/admins';
const USERS = '/super-admin/users';
const GROUPS = '/super-admin/groups';

export const allAdmins = (client: ApiClient, signal?: AbortSignal) => all<AdminRow>(client, ADMINS, signal);
export const allUsers = (client: ApiClient, signal?: AbortSignal) => all<UserRow>(client, USERS, signal);
export const groupMembers = (client: ApiClient, groupId: string, signal?: AbortSignal) => all<UserRow>(client, USERS, signal, { groupId });
export const allGroups = (client: ApiClient, signal?: AbortSignal) => all<GroupRow>(client, GROUPS, signal);

export const createAdmin = (client: ApiClient, body: { fullName: string; email: string; password: string }) => client.post<AdminRow>(ADMINS, body);
export const updateAdmin = (client: ApiClient, id: string, body: { fullName: string; email: string; newPassword?: string }) =>
  client.put<AdminRow>(`${ADMINS}/${id}`, body);

export const createUser = (
  client: ApiClient,
  body: { fullName: string; email: string; password: string; groupId?: string; permissions: UserPermissions },
) => client.post<UserRow>(USERS, body);
export const updateUser = (client: ApiClient, id: string, body: { fullName: string; email: string; newPassword?: string }) =>
  client.put<UserRow>(`${USERS}/${id}`, body);
export const assignGroup = (client: ApiClient, userId: string, groupId: string) => client.patch<unknown>(`${USERS}/${userId}/assign-group`, { groupId });
export const removeFromGroup = (client: ApiClient, userId: string) => client.delete<unknown>(`${USERS}/${userId}/group`);
/** Any account but a super admin's or one that leads a group: an admin without a group too. */
export const deleteAccount = (client: ApiClient, id: string) => client.delete<DeleteResult>(`${USERS}/${id}`);

export type AccountKind = 'admins' | 'users';
const accountPath = (kind: AccountKind) => (kind === 'admins' ? ADMINS : USERS);

export const toggleAccount = (client: ApiClient, kind: AccountKind, id: string) => client.patch<boolean>(`${accountPath(kind)}/${id}/toggle-active`);
export const resetDevice = (client: ApiClient, kind: AccountKind, id: string) => client.post<boolean>(`${accountPath(kind)}/${id}/reset-device`);
export const setFeatures = (client: ApiClient, kind: AccountKind, id: string, body: { canRecord: boolean; canCheck: boolean }) =>
  client.patch<unknown>(`${accountPath(kind)}/${id}/features`, body);

/** One of: months, an exact expiry, or unlimited. Returns the new expiry (null = unlimited). */
export const setSubscription = (
  client: ApiClient,
  kind: AccountKind,
  id: string,
  body: { months: number } | { expiresAt: string } | { unlimited: true },
) => client.put<string | null>(`${accountPath(kind)}/${id}/subscription`, body);

export const setUserRowLimit = (client: ApiClient, id: string, maxRows: number | null) => client.put<number | null>(`${USERS}/${id}/data-row-limit`, { maxRows });

/** A user without a group becomes an admin, who can then be given one. */
export const promoteUser = (client: ApiClient, id: string) => client.post<AdminRow>(`${USERS}/${id}/promote-to-admin`);
/** An admin without a group becomes a plain user, with these permissions. */
export const demoteAdmin = (client: ApiClient, id: string, permissions: UserPermissions) => client.post<UserRow>(`${ADMINS}/${id}/demote-to-user`, permissions);

export const createGroup = (client: ApiClient, body: { name: string; adminId: string }) => client.post<GroupRow>(GROUPS, body);
export const renameGroup = (client: ApiClient, id: string, name: string) => client.put<GroupRow>(`${GROUPS}/${id}`, { name });
export const toggleGroup = (client: ApiClient, id: string) => client.patch<boolean>(`${GROUPS}/${id}/toggle-active`);
export const assignAdmin = (client: ApiClient, id: string, adminId: string) => client.patch<GroupRow>(`${GROUPS}/${id}/assign-admin`, { adminId });
/** A member becomes the group's admin and takes over its files; the admin before becomes a member with these permissions. */
export const transferGroupAdmin = (client: ApiClient, id: string, newAdminUserId: string, oldAdminPermissions: UserPermissions) =>
  client.put<TransferResult>(`${GROUPS}/${id}/transfer-admin`, { newAdminUserId, oldAdminPermissions });
export const setGroupRowLimit = (client: ApiClient, id: string, maxRows: number | null) => client.put<number | null>(`${GROUPS}/${id}/data-row-limit`, { maxRows });
export const deleteGroup = (client: ApiClient, id: string) => client.delete<boolean>(`${GROUPS}/${id}`);

/** Whose files: a group's, or an account's outside any group. */
export type FilesScope = { kind: 'groups' | 'users'; id: string };
export const scopeFiles = (client: ApiClient, scope: FilesScope, signal?: AbortSignal) => client.get<ScopeFiles>(`/super-admin/${scope.kind}/${scope.id}/files`, { signal });
export const downloadScopeFile = (client: ApiClient, kind: 'data-files' | 'check-files', id: string, target: string, signal?: AbortSignal) =>
  client.download(`/super-admin/${kind}/${id}/download`, { destination: target, signal });

/** Queued by the server for every phone with notifications on. */
export const broadcast = (client: ApiClient, body: Broadcast) => client.post<unknown>('/Notifications/broadcast', body);
