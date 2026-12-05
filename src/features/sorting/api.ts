// The backend's sorting endpoints (ReferralJobsController, CertificatesController's batches and sort).
import type { ApiClient, TransferProgress } from '@/api/client';

import type { CertificateBatch, FilterType, HistoricalColumn, ReferralJob, SheetInfo } from './rules';

export type JobsPage = { items: ReferralJob[]; totalCount: number; page: number; pageSize: number };
export type CertificateSortResult = {
  referralJobId: string;
  batchNo: number;
  platesSent: number;
  duplicatePlates: number;
  skippedWithoutPlate: number;
  skippedFailed: number;
};

type Transfer = { onProgress?: (p: TransferProgress) => void; signal?: AbortSignal };

/** Reads the sheets of a referral file (the password, when the file is encrypted, goes in the query). */
export const inspectReferralFile = (client: ApiClient, fileUri: string, password: string | undefined, opts: Transfer = {}) =>
  client.upload<{ sheets: SheetInfo[] }>('/referral-jobs/upload/inspect', {
    fileUri,
    fieldName: 'file',
    query: { password: password?.trim() || undefined },
    onProgress: opts.onProgress,
    signal: opts.signal,
  });

/** Starts the job from the file; returns the job id. */
export const uploadReferralJob = (client: ApiClient, fileUri: string, fields: Record<string, string | number>, opts: Transfer = {}) =>
  client.upload<string>('/referral-jobs/upload', { fileUri, fieldName: 'File', fields, onProgress: opts.onProgress, signal: opts.signal });

export const pasteReferralJob = (client: ApiClient, platesText: string, filterType: FilterType, historicalColumns?: HistoricalColumn[]) =>
  client.post<string>('/referral-jobs/paste', { filterType, platesText, selectedHistoricalColumns: historicalColumns });

/** Sorts the plates of the active check file (always a full sort on the server). */
export const sortActiveCheckFile = (client: ApiClient) => client.post<string>('/referral-jobs/from-check-file');

export const jobStatus = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<ReferralJob>(`/referral-jobs/${id}`, { signal });

export const listJobs = (client: ApiClient, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<JobsPage>('/referral-jobs', { query: { page, pageSize }, signal });

export const jobResults = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<{ groups: { rows: { normalizedPlate: string }[] }[] }>(`/referral-jobs/${id}/results`, { signal });

export const exportJob = (client: ApiClient, id: string, target: string, signal?: AbortSignal) =>
  client.download(`/referral-jobs/${id}/export`, { destination: target, signal });

export const latestBatch = (client: ApiClient, signal?: AbortSignal) =>
  client.get<CertificateBatch | null>('/certificates/batches/latest', { signal });

export const listBatches = (client: ApiClient, pageNumber: number, pageSize: number, signal?: AbortSignal) =>
  client.get<{ items: CertificateBatch[]; totalCount: number }>('/certificates/batches', { query: { pageNumber, pageSize }, signal });

/** Sorts a certificate batch (the latest when no number). */
export const sortBatch = (client: ApiClient, batchNo: number | null, filterType: FilterType) =>
  client.post<CertificateSortResult>('/certificates/sort', { batchNo, filterType });
