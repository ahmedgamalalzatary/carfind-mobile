// Sort results (contract 8.4): the matched rows grouped by data file, their columns, duplicates,
// search, and the historical-record edit (ReferralJobService.BuildResultsAsync,
// DataFileService.UpdateHistoricalPlateAsync).
import type { ApiClient } from '@/api/client';
import { matchesPlate } from '@/features/checks/rules';

import { HISTORICAL_COLUMNS, type HistoricalColumn, type ReferralJob } from './rules';

/** ReferralResultRowDto */
export type ResultRow = {
  matchResultId: number;
  historicalPlateId: number;
  normalizedPlate: string;
  rawPlate: string;
  /** Set when the plate appears more than once (the same colour as in the Excel report). */
  colorIndex: number | null;
  dataColumns: Record<string, string | null>;
  referralColumns: Record<string, string | null>;
};

export type ResultGroup = { dataFileId: string; dataFileName: string; sortOrder: number; rows: ResultRow[] };

export type JobResults = { selectedHistoricalColumns: string[]; selectedReferralColumns: string[]; groups: ResultGroup[] };

export type UnmatchedRow = { referralPlateId: number; rawPlate: string; normalizedPlate: string };

export type Paged<T> = { items: T[]; totalCount: number; page: number; pageSize: number };

/** The server's duplicate colours (ReferralColorPalette), so the app matches the Excel report. */
export const DUPLICATE_COLORS = ['#D5BDAF', '#E9EDC9', '#BDE0FE', '#C6DABF', '#FFB35C', '#FEC89A', '#E7DED9', '#FFC8DD', '#D8E2DC', '#D5FFFC', '#FFA69E'];

export const duplicateColor = (index: number | null) => (index === null ? null : DUPLICATE_COLORS[index % DUPLICATE_COLORS.length]!);

export type ResultColumn = { key: string; label: string; kind: 'data' | 'referral' };

const dataLabel = (key: string) => HISTORICAL_COLUMNS.find((c) => c.value === key)?.label ?? key;

/** The job's columns after the plate: its referral columns, then its data columns. */
export function resultColumns(results: JobResults): ResultColumn[] {
  return [
    ...results.selectedReferralColumns.map((key) => ({ key, label: key, kind: 'referral' as const })),
    ...results.selectedHistoricalColumns.map((key) => ({ key, label: dataLabel(key), kind: 'data' as const })),
  ];
}

export const cellValue = (row: ResultRow, column: ResultColumn) =>
  (column.kind === 'data' ? row.dataColumns[column.key] : row.referralColumns[column.key]) ?? null;

export type FlatRow = ResultRow & { dataFileName: string };

export function flattenResults(results: JobResults): FlatRow[] {
  return results.groups.flatMap((g) => g.rows.map((r) => ({ ...r, dataFileName: g.dataFileName })));
}

/** Search by plate or any shown value. */
export function filterResultRows<T extends ResultRow>(rows: T[], search: string): T[] {
  const term = search.trim().toLowerCase();
  if (!term) return rows;
  return rows.filter(
    (r) =>
      matchesPlate(r.normalizedPlate, term) ||
      [...Object.values(r.dataColumns), ...Object.values(r.referralColumns)].some((v) => v?.toLowerCase().includes(term)),
  );
}

export function filterUnmatched(rows: UnmatchedRow[], search: string): UnmatchedRow[] {
  const term = search.trim();
  return term ? rows.filter((r) => matchesPlate(r.normalizedPlate, term) || r.rawPlate.includes(term)) : rows;
}

/** One record as text: the place, then the map link on its own line, then who, when and which car. */
export function rowCopyText(row: ResultRow, results: JobResults): string {
  const data = (key: HistoricalColumn) => row.dataColumns[key]?.trim() || null;
  const location = data('Location');
  const link = location && /^https?:\/\//i.test(location) ? location : null;
  const line = (parts: (string | null)[]) => parts.filter(Boolean).join(' \\ ');
  const place = [row.normalizedPlate.trim() || row.rawPlate.trim(), data('Notes'), data('Street'), data('District')];
  const details = [
    data('RecordedAt'),
    data('RecorderName'),
    data('VehicleType'),
    ...results.selectedReferralColumns.map((key) => row.referralColumns[key]?.trim() || null),
  ];
  if (!link) return line([...place, location, ...details]);
  return [line(place), link, line(details)].filter(Boolean).join('\n');
}

/** All results as text, in the format the users asked for in the first app: grouped by data file. */
export function resultsCopyText(results: JobResults): string {
  return results.groups
    .map((g) => `### ${g.dataFileName.trim() || 'ملف بيانات'}\n\n${g.rows.map((r) => rowCopyText(r, results)).join('\n────────────\n')}`)
    .join('\n\n');
}

const ALL_DATA_COLUMNS = HISTORICAL_COLUMNS.map((c) => c.value);

/**
 * The server writes every field of the record on an edit, but a result row carries only the job's
 * chosen columns: editing is offered only when the job shows all of them, so nothing is blanked.
 */
export const canEditRecord = (results: JobResults) => ALL_DATA_COLUMNS.every((c) => results.selectedHistoricalColumns.includes(c));

export type RecordEdit = Record<HistoricalColumn, string> & { rawPlate: string };

export function recordEditFrom(row: ResultRow): RecordEdit {
  const value = (c: HistoricalColumn) => row.dataColumns[c] ?? '';
  return {
    rawPlate: row.rawPlate,
    VehicleType: value('VehicleType'),
    Notes: value('Notes'),
    Location: value('Location'),
    Street: value('Street'),
    District: value('District'),
    RecordedAt: value('RecordedAt'),
    RecorderName: value('RecorderName'),
  };
}

const COORDINATES = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,،]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** A location is a link or "lat, lng"; returns a map link, or null. */
export function locationUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  if (/^https?:\/\//i.test(value.trim())) return value.trim();
  const match = COORDINATES.exec(value);
  return match ? `https://www.google.com/maps?q=${match[1]},${match[2]}` : null;
}

export const totalPages = (totalCount: number, pageSize: number) => Math.max(1, Math.ceil(totalCount / pageSize));

/** The stats strip: jobs on the page still running, and the plates they uploaded. */
export function jobStats(jobs: ReferralJob[]): { processing: number; plates: number } {
  return {
    processing: jobs.filter((j) => j.status === 'Processing').length,
    plates: jobs.reduce((sum, j) => sum + j.totalReferralPlates, 0),
  };
}

// ---------- server calls ----------

const orNull = (value: string) => (value.trim() ? value.trim() : null);

export const getResults = (client: ApiClient, id: string, signal?: AbortSignal) => client.get<JobResults>(`/referral-jobs/${id}/results`, { signal });

export const getUnmatched = (client: ApiClient, id: string, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<Paged<UnmatchedRow>>(`/referral-jobs/${id}/unmatched`, { query: { page, pageSize }, signal });

/** Removes the match from this result; with `fromDataFile` the record leaves its data file for good. */
export const removeMatch = (client: ApiClient, id: string, matchResultId: number, fromDataFile: boolean) =>
  client.delete<{ deletedFromDataFile: boolean }>(`/referral-jobs/${id}/results/${matchResultId}`, { query: { deleteFromDataFile: fromDataFile } });

export const updateRecord = (client: ApiClient, historicalPlateId: number, edit: RecordEdit) =>
  client.patch<{ historicalPlateId: number; normalizedPlate: string; syncedMatchResultsCount: number }>(`/HistoricalPlates/${historicalPlateId}`, {
    rawPlate: edit.rawPlate.trim(),
    vehicleType: orNull(edit.VehicleType),
    district: orNull(edit.District),
    street: orNull(edit.Street),
    location: orNull(edit.Location),
    recordedAt: orNull(edit.RecordedAt),
    notes: orNull(edit.Notes),
    recorderName: orNull(edit.RecorderName),
  });

export const appendJobToCheckFile = (client: ApiClient, id: string, bankName: string) =>
  client.post<{ appendedCount: number; skippedAlreadyInCheckFileCount: number }>(`/referral-jobs/${id}/append-All-to-check-file`, {
    bankName: orNull(bankName),
  });

export const whatsAppLink = (client: ApiClient, id: string) =>
  client.get<{ shareUrl: string; messagePreview: string }>(`/referral-jobs/${id}/share/whatsapp`);

export type ReportKind = 'full' | 'matched' | 'unmatched';
const REPORT_PATH: Record<ReportKind, string> = { full: 'export', matched: 'matched/export', unmatched: 'unmatched/export' };

export const exportReport = (client: ApiClient, id: string, kind: ReportKind, target: string, signal?: AbortSignal) =>
  client.download(`/referral-jobs/${id}/${REPORT_PATH[kind]}`, { destination: target, signal });

export const exportCombined = (client: ApiClient, ids: string[], target: string, signal?: AbortSignal) =>
  client.downloadPost('/referral-jobs/export-combined', { referralJobIds: ids }, { destination: target, signal });

export const deleteJob = (client: ApiClient, id: string) => client.delete<boolean>(`/referral-jobs/${id}`);

/** Returns how many were deleted. */
export const deleteAllJobs = (client: ApiClient) => client.delete<number>('/referral-jobs');
