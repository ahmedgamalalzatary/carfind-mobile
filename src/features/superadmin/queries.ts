import { useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { allAdmins, allGroups, allUsers, groupMembers, scopeFiles, type FilesScope } from './api';

export const superKeys = {
  all: ['super-admin'] as const,
  admins: ['super-admin', 'admins'] as const,
  users: ['super-admin', 'users'] as const,
  groups: ['super-admin', 'groups'] as const,
  members: (groupId: string) => ['super-admin', 'members', groupId] as const,
  files: (scope: FilesScope) => ['super-admin', 'files', scope.kind, scope.id] as const,
};

export const useAdmins = () => useQuery({ queryKey: superKeys.admins, queryFn: ({ signal }) => allAdmins(api(), signal) });
export const useUsers = () => useQuery({ queryKey: superKeys.users, queryFn: ({ signal }) => allUsers(api(), signal) });
export const useGroups = () => useQuery({ queryKey: superKeys.groups, queryFn: ({ signal }) => allGroups(api(), signal) });
export const useGroupMembers = (groupId: string) =>
  useQuery({ queryKey: superKeys.members(groupId), queryFn: ({ signal }) => groupMembers(api(), groupId, signal) });
export const useScopeFiles = (scope: FilesScope) => useQuery({ queryKey: superKeys.files(scope), queryFn: ({ signal }) => scopeFiles(api(), scope, signal) });

/** Every super admin list read again after a change. */
export const refreshAll = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: superKeys.all });
