// The recording archive (contract 6, tab "تفريغ اللوحات المسجلة"): every transcribed plate, kept
// after its recording is deleted (RecordingArchiveController / RecordingArchiveService).
import type { ApiClient } from '@/api/client';
import type { Paged } from '@/features/checks/api';
import { matchesPlate, type PlateFilter } from '@/features/checks/rules';

/** RecordingArchiveRowDto */
export type ArchiveRow = {
  id: number;
  normalizedPlate: string;
  rawPlate: string;
  notes: string | null;
  vehicleType: string | null;
  district: string | null;
  street: string | null;
  recordedAt: string;
  locationLink: string | null;
  recorderName: string | null;
  sourceSessionId: string | null;
  appendedToDataFileId: string | null;
  isMatched: boolean;
};

export type ArchivePage = { title: string; items: Paged<ArchiveRow> };

/** The server writes every field of the row, so the whole row is sent. */
export type ArchiveEdit = {
  rawPlate: string;
  vehicleType: string;
  district: string;
  street: string;
  notes: string;
  recorderName: string;
  applyDistrictStreetToWholeSession: boolean;
};

const orNull = (value: string) => (value.trim() ? value.trim() : null);

export const listArchive = (client: ApiClient, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<ArchivePage>('/recording-archive', { query: { page, pageSize }, signal });

export const updateArchiveRow = (client: ApiClient, id: number, edit: ArchiveEdit) =>
  client.patch<boolean>(`/recording-archive/${id}`, {
    rawPlate: edit.rawPlate,
    vehicleType: orNull(edit.vehicleType),
    district: orNull(edit.district),
    street: orNull(edit.street),
    notes: orNull(edit.notes),
    recorderName: orNull(edit.recorderName),
    applyDistrictStreetToWholeSession: edit.applyDistrictStreetToWholeSession,
  });

export const deleteArchiveRow = (client: ApiClient, id: number) => client.delete<boolean>(`/recording-archive/${id}`);

export const clearArchive = (client: ApiClient) => client.delete<boolean>('/recording-archive');

export const exportArchive = (client: ApiClient, target: string, signal?: AbortSignal) =>
  client.download('/recording-archive/export', { destination: target, signal });

export const convertArchive = (client: ApiClient, target: { existingDataFileId: string } | { newDataFileName: string }) =>
  client.post<{ dataFileId: string; appendedCount: number }>('/recording-archive/convert-to-data-file', target);

const contains = (value: string | null, term: string) => Boolean(value && value.toLowerCase().includes(term));

export function filterArchive(rows: ArchiveRow[], search: string, filter: PlateFilter): ArchiveRow[] {
  const term = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'matched' && !r.isMatched) return false;
    if (filter === 'clean' && r.isMatched) return false;
    if (!term) return true;
    return (
      matchesPlate(r.normalizedPlate, term) ||
      contains(r.district, term) ||
      contains(r.street, term) ||
      contains(r.recorderName, term) ||
      contains(r.notes, term) ||
      contains(r.vehicleType, term)
    );
  });
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Contract 6: the suggested name of a new data file made from the archive. */
export function archiveDefaultName(date: Date = new Date()): string {
  return `أرشيف تسجيلات ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
