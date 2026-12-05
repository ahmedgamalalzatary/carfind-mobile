// The backend's data-file and check-file endpoints (DataFilesController, CheckFilesController).
import type { ApiClient, TransferProgress } from '@/api/client';

import type { CheckFile, DataFile, DataFilesHeader, ImportStatus } from './rules';

export type DataFilesList = { header: DataFilesHeader; items: DataFile[] };
export type ImportState = { id: string; status: ImportStatus; rowCount: number; importError: string | null };
export type Bank = { name: string; plateCount: number };
export type ReplaceResult = {
  bankName: string;
  deletedCount: number;
  insertedCount: number;
  skippedDuplicateCount: number;
  plateColumn: string | null;
  vehicleTypeColumn: string | null;
  chassisColumn: string | null;
};

export type UploadArgs = {
  /** A local file whose name is the one the server will keep (see stageForUpload). */
  fileUri: string;
  onProgress?: (progress: TransferProgress) => void;
  signal?: AbortSignal;
};

// ---------- data files ----------

export const listDataFiles = (client: ApiClient, signal?: AbortSignal) => client.get<DataFilesList>('/data-files', { signal });

/** Starts the import; returns the new file's id. Watch it with dataFileImportStatus. */
export const uploadDataFile = (client: ApiClient, args: UploadArgs & { password?: string }) =>
  client.upload<string>('/data-files', {
    fileUri: args.fileUri,
    fieldName: 'File',
    fields: { Password: args.password?.trim() || undefined },
    onProgress: args.onProgress,
    signal: args.signal,
  });

export const appendToDataFile = (client: ApiClient, id: string, args: UploadArgs) =>
  client.upload<boolean>(`/data-files/${id}/append`, {
    fileUri: args.fileUri,
    fieldName: 'File',
    onProgress: args.onProgress,
    signal: args.signal,
  });

export const dataFileImportStatus = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<ImportState>(`/data-files/${id}/import-status`, { signal });

export const toggleDataFile = (client: ApiClient, id: string) => client.patch<boolean>(`/data-files/${id}/toggle-active`);

export const reorderDataFiles = (client: ApiClient, items: { id: string; sortOrder: number }[]) =>
  client.patch<boolean>('/data-files/reorder', { items });

export const deleteDataFile = (client: ApiClient, id: string) => client.delete<boolean>(`/data-files/${id}`);

/** Downloads into `folder` (ends with "/"); the server names the file. Returns its local URI. */
export const downloadDataFile = (client: ApiClient, id: string, folder: string, signal?: AbortSignal) =>
  client.download(`/data-files/${id}/download`, { destination: folder, signal });

// ---------- check files ----------

export const listCheckFiles = (client: ApiClient, signal?: AbortSignal) => client.get<CheckFile[]>('/check-files', { signal });

/** The upload becomes the active reference (the server turns the previous one off). */
export const uploadCheckFile = (client: ApiClient, args: UploadArgs) =>
  client.upload<CheckFile>('/check-files', {
    fileUri: args.fileUri,
    fieldName: 'File',
    onProgress: args.onProgress,
    signal: args.signal,
  });

export const toggleCheckFile = (client: ApiClient, id: string) => client.patch<boolean>(`/check-files/${id}/toggle-active`);

export const deleteCheckFile = (client: ApiClient, id: string) => client.delete<boolean>(`/check-files/${id}`);

export const listBanks = (client: ApiClient, signal?: AbortSignal) => client.get<Bank[]>('/check-files/banks', { signal });

export const replaceBankPlates = (client: ApiClient, args: UploadArgs & { bankName: string }) =>
  client.upload<ReplaceResult>('/check-files/replace-bank-plates', {
    fileUri: args.fileUri,
    fieldName: 'File',
    fields: { BankName: args.bankName.trim() },
    onProgress: args.onProgress,
    signal: args.signal,
  });

export const exportCheckFile = (client: ApiClient, id: string, folder: string, signal?: AbortSignal) =>
  client.download(`/check-files/${id}/export`, { destination: folder, signal });
