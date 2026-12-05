// Server data for the file pages, kept fresh while imports run.
import { useQuery } from '@tanstack/react-query';

import { api } from '@/api';

import { dataFileImportStatus, listBanks, listCheckFiles, listDataFiles } from './api';
import { importOutcome, isImporting, type WatchedImport } from './rules';

export const fileKeys = {
  dataFiles: ['data-files'] as const,
  importStatus: (id: string) => ['data-files', id, 'import-status'] as const,
  checkFiles: ['check-files'] as const,
  banks: ['check-files', 'banks'] as const,
};

/** How often to look again while a file imports. */
export const IMPORT_POLL_MS = 2_500;

export function useDataFiles() {
  return useQuery({
    queryKey: fileKeys.dataFiles,
    queryFn: ({ signal }) => listDataFiles(api(), signal),
    refetchInterval: (query) => (query.state.data?.items.some((f) => isImporting(f.importStatus)) ? IMPORT_POLL_MS : false),
  });
}

/** Reads the watched file's import state every few seconds until importOutcome says it ended. */
export function useImportStatus(watched: WatchedImport | null) {
  return useQuery({
    queryKey: fileKeys.importStatus(watched?.id ?? ''),
    queryFn: ({ signal }) => dataFileImportStatus(api(), watched!.id, signal),
    enabled: watched !== null,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) =>
      watched && query.state.data && importOutcome(watched, query.state.data).done ? false : IMPORT_POLL_MS,
  });
}

export function useCheckFiles() {
  return useQuery({ queryKey: fileKeys.checkFiles, queryFn: ({ signal }) => listCheckFiles(api(), signal) });
}

export function useBanks(enabled: boolean) {
  return useQuery({ queryKey: fileKeys.banks, queryFn: ({ signal }) => listBanks(api(), signal), enabled });
}
