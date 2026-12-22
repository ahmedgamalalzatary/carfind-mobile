// The backend's team endpoints: AdminController (`/api/admin`, role Admin) and
// MemberLocationsController.
import type { ApiClient } from '@/api/client';

import type { DataFilePermission, MatchedPage, Member, MemberLocation, MemberPermissions, MembersPage } from './rules';
import { PAGE_SIZE, PLATES_PAGE, platesTerm } from './rules';

const paging = (page: number, search: string, pageSize = PAGE_SIZE) => ({ pageNumber: page, pageSize, searchTerm: search.trim() || undefined });

export const listMembers = (client: ApiClient, page: number, search: string, signal?: AbortSignal, pageSize = PAGE_SIZE) =>
  client.get<MembersPage>('/admin/users', { query: paging(page, search, pageSize), signal });

export const memberDetail = (client: ApiClient, id: string, signal?: AbortSignal) => client.get<Member>(`/admin/users/${id}`, { signal });

export const updateMember = (client: ApiClient, id: string, body: { fullName: string; email: string }) =>
  client.put<Member>(`/admin/users/${id}`, body);

export const removeFromGroup = (client: ApiClient, id: string) => client.delete<boolean>(`/admin/users/${id}/group`);

export const resetMemberDevice = (client: ApiClient, id: string) => client.post<boolean>(`/admin/users/${id}/reset-device`);

export const updateMemberPermissions = (client: ApiClient, id: string, body: MemberPermissions) =>
  client.put<MemberPermissions>(`/admin/users/${id}/permissions`, body);

export const memberDataFiles = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<DataFilePermission[]>(`/admin/users/${id}/data-file-permissions`, { signal });

/** Replaces the member's whole list. */
export const setMemberDataFiles = (client: ApiClient, id: string, dataFileIds: string[]) =>
  client.put<DataFilePermission[]>(`/admin/users/${id}/data-file-permissions`, { dataFileIds });

/** The group's matched plates, or one member's when `userId` is given. */
export const matchedPlates = (client: ApiClient, userId: string | undefined, page: number, search: string, signal?: AbortSignal) =>
  client.get<MatchedPage>(userId ? `/admin/users/${userId}/matched-plates` : '/admin/matched-plates', { query: paging(page, platesTerm(search), PLATES_PAGE), signal });

/** Asks every member's phone for one reading; waits up to ~8 s for the answers. */
export const requestMemberLocations = (client: ApiClient) =>
  client.post<MemberLocation[]>('/member-locations/request', undefined, { timeoutMs: 30_000 });
