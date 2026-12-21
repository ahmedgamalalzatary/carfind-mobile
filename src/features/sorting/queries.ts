import { useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { listJobs } from './api';

export const sortingKeys = {
  all: ['referral-jobs'] as const,
  latest: ['referral-jobs', 'latest'] as const,
};

export const JOB_POLL_MS = 2_000;

/** The newest job, read again every few seconds while it runs. */
export function useLatestJob() {
  return useQuery({
    queryKey: sortingKeys.latest,
    queryFn: async ({ signal }) => (await listJobs(api(), 1, 1, signal)).items[0] ?? null,
    refetchInterval: (query) => (query.state.data?.status === 'Processing' ? JOB_POLL_MS : false),
  });
}

export const refreshJobs = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: sortingKeys.all });
