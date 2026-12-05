// The signed-in user's permissions and group, from the server (contract 2: permissions are read
// again on app start and whenever the user comes back to the app).
import { useQuery } from '@tanstack/react-query';

import { api } from '@/api';

import { fetchMyGroup, fetchPermissions } from './api';

export const meKeys = {
  permissions: ['me', 'permissions'] as const,
  group: ['me', 'group'] as const,
};

export function useMyPermissions() {
  return useQuery({
    queryKey: meKeys.permissions,
    queryFn: ({ signal }) => fetchPermissions(api(), signal),
    refetchOnWindowFocus: 'always',
  });
}

export function useMyGroup() {
  return useQuery({
    queryKey: meKeys.group,
    queryFn: ({ signal }) => fetchMyGroup(api(), signal),
  });
}
