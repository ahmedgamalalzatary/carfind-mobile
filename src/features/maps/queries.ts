import { useQuery } from '@tanstack/react-query';

import { api } from '@/api';

import { latestMap, uploadedMap } from './api';

export const mapKeys = {
  latest: ['maps', 'latest'] as const,
  uploaded: ['maps', 'uploaded-file'] as const,
};

export function useLatestMap(enabled: boolean) {
  return useQuery({ queryKey: mapKeys.latest, queryFn: ({ signal }) => latestMap(api(), signal), enabled });
}

export function useUploadedMap(enabled: boolean) {
  return useQuery({ queryKey: mapKeys.uploaded, queryFn: ({ signal }) => uploadedMap(api(), signal), enabled });
}
