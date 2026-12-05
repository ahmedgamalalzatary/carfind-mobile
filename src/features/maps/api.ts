// The backend's map endpoints (MapsController). Both sources answer 404 when there is nothing yet
// (no finished sort, no uploaded file): that is an empty map, not an error.
import type { ApiClient, TransferProgress } from '@/api/client';
import { ApiError } from '@/api/errors';

import type { LatestMap, UploadedMap } from './rules';

const emptyOn404 = async <T,>(request: Promise<T>): Promise<T | null> => {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

export const latestMap = (client: ApiClient, signal?: AbortSignal) => emptyOn404(client.get<LatestMap>('/maps/latest', { signal }));

export const uploadedMap = (client: ApiClient, signal?: AbortSignal) => emptyOn404(client.get<UploadedMap>('/maps/uploaded-file', { signal }));

/** Uploads or replaces the map file (Excel/CSV, up to 20 MB), reading the chosen sheet. */
export const uploadMapFile = (
  client: ApiClient,
  fileUri: string,
  sheetIndex: number,
  opts: { onProgress?: (p: TransferProgress) => void; signal?: AbortSignal } = {},
) => client.upload<UploadedMap>('/maps/uploaded-file', { fileUri, fieldName: 'File', fields: { SheetIndex: sheetIndex }, ...opts });

export const deleteMapFile = (client: ApiClient) => client.delete<boolean>('/maps/uploaded-file');
