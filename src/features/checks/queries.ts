import { keepPreviousData, useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { allPlates, listSessions, sessionPlates } from './api';

export const checkKeys = {
  all: ['check-sessions'] as const,
  sessions: ['check-sessions', 'list'] as const,
  sessionPlates: (id: string, page: number) => ['check-sessions', id, 'plates', page] as const,
  allPlates: (page: number) => ['check-sessions', 'plates', page] as const,
  log: ['check-sessions', 'log'] as const,
  totals: ['check-sessions', 'totals'] as const,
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

/** Plates the live table loads at once. */
const LOG_PAGE_SIZE = 200;

/** All checked plates for the live table, the newest first; `askedAt` tells which plates on the phone are newer. */
export function usePlateLog() {
  return useInfiniteQuery({
    queryKey: checkKeys.log,
    queryFn: async ({ pageParam, signal }) => {
      const askedAt = Date.now();
      return { ...(await allPlates(api(), pageParam, LOG_PAGE_SIZE, signal)), askedAt };
    },
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.length < last.totalPages ? pages.length + 1 : undefined),
  });
}

/** The sessions' totals for the live page's counters, with when they were asked for. */
export function useCheckTotals() {
  return useQuery({
    queryKey: checkKeys.totals,
    queryFn: async ({ signal }) => {
      const askedAt = Date.now();
      return { sessions: await listSessions(api(), signal), askedAt };
    },
  });
}

/** After any change, every list of sessions and plates is read again. */
export const refreshChecks = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: checkKeys.all });
