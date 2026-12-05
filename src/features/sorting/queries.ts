import { useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { latestBatch, listBatches, listJobs } from './api';

export const sortingKeys = {
  all: ['referral-jobs'] as const,
  latest: ['referral-jobs', 'latest'] as const,
  latestBatch: ['certificates', 'batches', 'latest'] as const,
  batches: ['certificates', 'batches'] as const,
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

export function useLatestBatch(enabled: boolean) {
  return useQuery({ queryKey: sortingKeys.latestBatch, queryFn: ({ signal }) => latestBatch(api(), signal), enabled });
}

export function useBatches(enabled: boolean) {
  return useQuery({
    queryKey: sortingKeys.batches,
    queryFn: async ({ signal }) => (await listBatches(api(), 1, 20, signal)).items,
    enabled,
  });
}

export const refreshJobs = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: sortingKeys.all });
