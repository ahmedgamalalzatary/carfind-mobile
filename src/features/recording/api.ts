// The backend's recording endpoints (RecordingSessionsController).
import type { ApiClient, TransferProgress } from '@/api/client';
import type { Paged } from '@/features/checks/api';

import {
  audioMime,
  DEFAULT_SHEET_NAME,
  type GpsPoint,
  type RecordedPlate,
  type RecordingDetail,
  type RecordingInfo,
  type RecordingProgress,
  type RecordingSummary,
  type TrackingMode,
} from './rules';

export type CreateRecording = RecordingInfo & { trackingMode: TrackingMode; trackingIntervalSeconds: number };
export type AppendMode = 'All' | 'MatchedOnly' | 'UnmatchedOnly';
export type RecordingManualCheck = RecordingInfo & { plateNumber: string; vehicleType?: string; latitude: number; longitude: number };
export type RecordingManualCheckResult = { sessionId: string; displayName: string; plate: RecordedPlate };

const trimmed = (value: string | undefined) => (value && value.trim() ? value.trim() : undefined);

export const createRecording = (client: ApiClient, input: CreateRecording) =>
  client.post<{ id: string; displayName: string }>('/recording-sessions', {
    recorderName: input.recorderName.trim(),
    district: input.district.trim(),
    street: input.street.trim(),
    excelSheetName: trimmed(input.excelSheetName) ?? DEFAULT_SHEET_NAME,
    trackingMode: input.trackingMode,
    trackingIntervalSeconds: input.trackingIntervalSeconds,
  });

export const addGpsPoints = (client: ApiClient, id: string, points: GpsPoint[]) =>
  client.post<boolean>(`/recording-sessions/${id}/gps-points`, { points });

/** Uploads the audio; the server answers 202 and transcribes in the background. */
export const completeRecording = (
  client: ApiClient,
  id: string,
  fileUri: string,
  opts: { onProgress?: (p: TransferProgress) => void; signal?: AbortSignal } = {},
) =>
  client.upload<boolean>(`/recording-sessions/${id}/complete`, {
    fileUri,
    fieldName: 'audio',
    mimeType: audioMime(fileUri),
    onProgress: opts.onProgress,
    signal: opts.signal,
  });

export const recordingProgress = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<RecordingProgress>(`/recording-sessions/${id}/status`, { signal });

export const matchedPlates = (client: ApiClient, id: string, page = 1, pageSize = 50, signal?: AbortSignal) =>
  client.get<Paged<RecordedPlate>>(`/recording-sessions/${id}/matched`, { query: { page, pageSize }, signal });

export const recordingPlates = (client: ApiClient, id: string, page: number, pageSize: number, signal?: AbortSignal) =>
  client.get<Paged<RecordedPlate>>(`/recording-sessions/${id}/plates`, { query: { page, pageSize }, signal });

export const listRecordings = (client: ApiClient, signal?: AbortSignal) =>
  client.get<RecordingSummary[]>('/recording-sessions', { signal });

export const recordingDetail = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<RecordingDetail>(`/recording-sessions/${id}`, { signal });

export const retryRecording = (client: ApiClient, id: string) => client.post<boolean>(`/recording-sessions/${id}/retry`);

export const updateRecordingPlace = (client: ApiClient, id: string, place: { district: string; street: string }) =>
  client.patch<boolean>(`/recording-sessions/${id}`, { district: place.district.trim(), street: place.street.trim() });

export const appendRecordingToDataFile = (client: ApiClient, id: string, dataFileId: string, appendMode: AppendMode) =>
  client.post<{ appendedCount: number }>(`/recording-sessions/${id}/append-to-data-file`, { dataFileId, appendMode });

export const deleteRecording = (client: ApiClient, id: string) => client.delete<boolean>(`/recording-sessions/${id}`);

/** Returns how many were deleted. */
export const deleteAllRecordings = (client: ApiClient) => client.delete<number>('/recording-sessions');

export const exportRecording = (client: ApiClient, id: string, target: string, signal?: AbortSignal) =>
  client.download(`/recording-sessions/${id}/export`, { destination: target, signal });

export const downloadRecordingAudio = (client: ApiClient, id: string, target: string, signal?: AbortSignal) =>
  client.download(`/recording-sessions/${id}/audio`, { destination: target, signal });

/** A manual plate during a recording; the server keeps it as its own one-plate session. */
export const recordingManualCheck = (client: ApiClient, input: RecordingManualCheck) =>
  client.post<RecordingManualCheckResult>('/recording-sessions/manual-check', {
    district: input.district.trim(),
    street: input.street.trim(),
    excelSheetName: trimmed(input.excelSheetName),
    plateNumber: input.plateNumber,
    vehicleType: trimmed(input.vehicleType),
    recorderName: input.recorderName.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
  });
