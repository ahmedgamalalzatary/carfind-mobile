import { useQuery } from '@tanstack/react-query';

import { api } from '@/api';

import { latestMap, uploadedMap } from './api';

export const mapKeys = {
  latest: ['maps', 'latest'] as const,
  uploaded: ['maps', 'uploaded-file'] as const,
};

export function useLatestMap() {
  return useQuery({ queryKey: mapKeys.latest, queryFn: ({ signal }) => latestMap(api(), signal) });
}

export function useUploadedMap() {
  return useQuery({ queryKey: mapKeys.uploaded, queryFn: ({ signal }) => uploadedMap(api(), signal) });
}
