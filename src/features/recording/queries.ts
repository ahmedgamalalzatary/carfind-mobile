import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { listRecordings, matchedPlates, recordingDetail, recordingPlates } from './api';
import { isProcessing } from './rules';

export const recordingKeys = {
  all: ['recordings'] as const,
  list: ['recordings', 'list'] as const,
  detail: (id: string) => ['recordings', id, 'detail'] as const,
  plates: (id: string, matchedOnly: boolean, page: number) => ['recordings', id, matchedOnly ? 'matched' : 'plates', page] as const,
};

export const PLATES_PAGE_SIZE = 50;

/** While a recording is being transcribed, the list is read again every few seconds. */
export function useRecordings() {
  return useQuery({
    queryKey: recordingKeys.list,
    queryFn: ({ signal }) => listRecordings(api(), signal),
    refetchInterval: (query) => (query.state.data?.some((r) => isProcessing(r.status)) ? 5_000 : false),
  });
}

export function useRecordingDetail(id: string | null) {
  return useQuery({
    queryKey: recordingKeys.detail(id ?? ''),
    queryFn: ({ signal }) => recordingDetail(api(), id!, signal),
    enabled: Boolean(id),
  });
}

export function useRecordingPlates(id: string, matchedOnly: boolean, page: number) {
  return useQuery({
    queryKey: recordingKeys.plates(id, matchedOnly, page),
    queryFn: ({ signal }) =>
      matchedOnly ? matchedPlates(api(), id, page, PLATES_PAGE_SIZE, signal) : recordingPlates(api(), id, page, PLATES_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
}

export const refreshRecordings = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: recordingKeys.all });
