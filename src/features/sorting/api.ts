// The backend's sorting endpoints (ReferralJobsController).
import type { ApiClient, TransferProgress } from '@/api/client';
import { ApiError } from '@/api/errors';

import type { FilterType, HistoricalColumn, ReferralJob, SheetInfo } from './rules';

export type JobsPage = { items: ReferralJob[]; totalCount: number; page: number; pageSize: number };

type Transfer = { onProgress?: (p: TransferProgress) => void; signal?: AbortSignal };

/** The file's sheets, and the id the server keeps the file under for half an hour (null when it could not). */
export type InspectedFile = { sheets: SheetInfo[]; uploadId?: string | null };

/** Reads the sheets of a referral file (the password, when the file is encrypted, goes in the query). */
export const inspectReferralFile = (client: ApiClient, fileUri: string, password: string | undefined, opts: Transfer = {}) =>
  client.upload<InspectedFile>('/referral-jobs/upload/inspect', {
    fileUri,
    fieldName: 'file',
    query: { password: password?.trim() || undefined },
    onProgress: opts.onProgress,
    signal: opts.signal,
  });

/** Reading a big file and storing its plates takes the server a while. */
const START_MS = 120_000;

/**
 * Starts the job; returns its id. A file the server kept is not sent again, unless it is gone by now. The job
 * takes the kept file's id, so "already used" means an answer was lost on the way: the job is there.
 */
export async function startReferralJob(client: ApiClient, file: { uri: string; uploadId: string | null }, fields: Record<string, string | number>, opts: Transfer = {}): Promise<string> {
  const { uploadId } = file;
  if (uploadId) {
    try {
      return await client.post<string>('/referral-jobs/upload', { ...fields, UploadId: uploadId }, { form: true, signal: opts.signal, timeoutMs: START_MS });
    } catch (error) {
      const codes = error instanceof ApiError ? error.serverErrors : [];
      if (codes.includes('UPLOAD_ALREADY_CONSUMED')) return uploadId;
      if (!codes.includes('UPLOAD_EXPIRED_OR_MISSING')) throw error;
    }
  }
  return uploadReferralJob(client, file.uri, fields, opts);
}

const uploadReferralJob = (client: ApiClient, fileUri: string, fields: Record<string, string | number>, opts: Transfer = {}) =>
  client.upload<string>('/referral-jobs/upload', { fileUri, fieldName: 'File', fields, onProgress: opts.onProgress, signal: opts.signal });

export const pasteReferralJob = (client: ApiClient, platesText: string, filterType: FilterType, historicalColumns?: HistoricalColumn[]) =>
  client.post<string>('/referral-jobs/paste', { filterType, platesText, selectedHistoricalColumns: historicalColumns });

/** Sorts the plates of the active check file (always a full sort on the server). */
export const sortActiveCheckFile = (client: ApiClient) => client.post<string>('/referral-jobs/from-check-file');

export const jobStatus = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<ReferralJob>(`/referral-jobs/${id}`, { signal });

export const listJobs = (client: ApiClient, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<JobsPage>('/referral-jobs', { query: { page, pageSize }, signal });

export const exportJob = (client: ApiClient, id: string, target: string, signal?: AbortSignal) =>
  client.download(`/referral-jobs/${id}/export`, { destination: target, signal });
