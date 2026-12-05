import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { certificateDetail, listCertificates, syncStatus, systemStatus } from './api';
import { certificateQuery, type ListState } from './rules';

export const certificateKeys = {
  all: ['certificates'] as const,
  list: (state: ListState) => ['certificates', 'list', state] as const,
  detail: (id: string) => ['certificates', 'detail', id] as const,
  status: ['certificates', 'admin', 'status'] as const,
  syncStatus: ['certificates', 'admin', 'sync-status'] as const,
};

/** Minutes east of UTC, as the server's "today" wants it. */
export const phoneOffsetMinutes = () => -new Date().getTimezoneOffset();

export function useCertificates(state: ListState) {
  return useQuery({
    queryKey: certificateKeys.list(state),
    queryFn: ({ signal }) => listCertificates(api(), certificateQuery(state, phoneOffsetMinutes()), signal),
    placeholderData: keepPreviousData,
  });
}

export function useCertificate(id: string | null) {
  return useQuery({
    queryKey: certificateKeys.detail(id ?? ''),
    queryFn: ({ signal }) => certificateDetail(api(), id!, signal),
    enabled: id !== null,
  });
}

export function useSystemStatus() {
  return useQuery({ queryKey: certificateKeys.status, queryFn: ({ signal }) => systemStatus(api(), false, signal) });
}

export function useSyncStatus(enabled: boolean) {
  return useQuery({ queryKey: certificateKeys.syncStatus, queryFn: ({ signal }) => syncStatus(api(), signal), enabled });
}

/** Lists, batches, details and the Drive status read again. */
export const refreshCertificates = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: certificateKeys.all });
