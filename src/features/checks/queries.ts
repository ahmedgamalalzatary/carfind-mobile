import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { allPlates, listSessions, sessionPlates } from './api';

export const checkKeys = {
  all: ['check-sessions'] as const,
  sessions: ['check-sessions', 'list'] as const,
  sessionPlates: (id: string, page: number) => ['check-sessions', id, 'plates', page] as const,
  allPlates: (page: number) => ['check-sessions', 'plates', page] as const,
};

export const PAGE_SIZE = 50;

export function useCheckSessions() {
  return useQuery({ queryKey: checkKeys.sessions, queryFn: ({ signal }) => listSessions(api(), signal) });
}

export function useSessionPlates(sessionId: string, page: number) {
  return useQuery({
    queryKey: checkKeys.sessionPlates(sessionId, page),
    queryFn: ({ signal }) => sessionPlates(api(), sessionId, page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
}

export function useAllPlates(page: number) {
  return useQuery({
    queryKey: checkKeys.allPlates(page),
    queryFn: ({ signal }) => allPlates(api(), page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
}

/** After any change, every list of sessions and plates is read again. */
export const refreshChecks = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: checkKeys.all });
