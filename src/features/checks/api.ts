// The backend's live-check REST endpoints (CheckSessionsController). The real-time part (the hub)
// comes in phase 5.
import type { ApiClient } from '@/api/client';

import type { CheckRow, CheckSessionSummary, PlateResult } from './rules';

export type Paged<T> = { items: T[]; pageNumber: number; pageSize: number; totalCount: number; totalPages: number };

export type ManualCheckInput = {
  plateNumber: string;
  vehicleType?: string;
  recorderName?: string;
  district?: string;
  street?: string;
  excelSheetName?: string;
  latitude: number;
  longitude: number;
};

export type ManualCheckResult = { sessionId: string; displayName: string; plate: PlateResult };

export type RowEdit = {
  rawPlate: string;
  vehicleType?: string;
  district?: string;
  street?: string;
  recorderName?: string;
  applyDistrictStreetToWholeSession: boolean;
};

export type ConvertTarget = { existingDataFileId: string } | { newDataFileName: string };
export type ConvertResult = { dataFileId: string; appendedCount: number };

const blankToUndefined = (value: string | undefined) => (value && value.trim() ? value.trim() : undefined);

export const manualCheck = (client: ApiClient, input: ManualCheckInput) =>
  client.post<ManualCheckResult>('/check-sessions/manual-check', {
    plateNumber: input.plateNumber,
    vehicleType: blankToUndefined(input.vehicleType),
    recorderName: blankToUndefined(input.recorderName),
    district: blankToUndefined(input.district),
    street: blankToUndefined(input.street),
    excelSheetName: blankToUndefined(input.excelSheetName),
    latitude: input.latitude,
    longitude: input.longitude,
  });

export const listSessions = (client: ApiClient, signal?: AbortSignal) =>
  client.get<CheckSessionSummary[]>('/check-sessions', { signal });

export const sessionPlates = (client: ApiClient, sessionId: string, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<Paged<CheckRow>>(`/check-sessions/${sessionId}/plates`, { query: { page, pageSize }, signal });

export const allPlates = (client: ApiClient, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<Paged<CheckRow>>('/check-sessions/plates', { query: { page, pageSize }, signal });

export const updateRow = (client: ApiClient, id: number, edit: RowEdit) =>
  client.put<boolean>(`/check-sessions/plates/${id}`, {
    rawPlate: edit.rawPlate,
    vehicleType: blankToUndefined(edit.vehicleType),
    district: blankToUndefined(edit.district),
    street: blankToUndefined(edit.street),
    recorderName: blankToUndefined(edit.recorderName),
    applyDistrictStreetToWholeSession: edit.applyDistrictStreetToWholeSession,
  });

export const deleteRow = (client: ApiClient, id: number) => client.delete<boolean>(`/check-sessions/plates/${id}`);

export const deleteSession = (client: ApiClient, sessionId: string) => client.delete<boolean>(`/check-sessions/${sessionId}`);

/** Returns how many sessions were deleted. */
export const deleteAllSessions = (client: ApiClient) => client.delete<number>('/check-sessions');

export const exportSession = (client: ApiClient, sessionId: string, target: string, signal?: AbortSignal) =>
  client.download(`/check-sessions/${sessionId}/export`, { destination: target, signal });

/** One Excel for several sessions (a POST on the server). */
export const exportSessions = (client: ApiClient, sessionIds: string[], target: string, signal?: AbortSignal) =>
  client.downloadPost('/check-sessions/multi-export', { sessionIds }, { destination: target, signal });

export const exportAllPlates = (client: ApiClient, target: string, signal?: AbortSignal) =>
  client.download('/check-sessions/export', { destination: target, signal });

/** Every live-check plate not converted before goes into a data file. */
export const convertToDataFile = (client: ApiClient, target: ConvertTarget) =>
  client.post<ConvertResult>('/check-sessions/convert-to-data-file', target);
