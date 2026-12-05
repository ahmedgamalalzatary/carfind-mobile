// The backend's certificate endpoints: CertificatesController (everyone) and
// CertificateAdminController (the Drive tab, shown to the super admin only).
import type { ApiClient } from '@/api/client';

import type { CertificateDetail, CertificatePage, DriveCheck, SyncStatus, SystemStatus } from './rules';

export const listCertificates = (client: ApiClient, query: Record<string, string | number | boolean>, signal?: AbortSignal) =>
  client.get<CertificatePage>('/certificates', { query, signal });

export const certificateDetail = (client: ApiClient, id: string, signal?: AbortSignal) =>
  client.get<CertificateDetail>(`/certificates/${id}`, { signal });

/** The PDF, streamed from Drive, into a local file; returns its URI. */
export const downloadCertificatePdf = (client: ApiClient, id: string, target: string, signal?: AbortSignal) =>
  client.download(`/certificates/${id}/view`, { destination: target, signal });

const ADMIN = '/admin/certificates';

export const systemStatus = (client: ApiClient, check: boolean, signal?: AbortSignal) =>
  client.get<SystemStatus>(`${ADMIN}/status`, { query: { check }, signal });

export const triggerSync = (client: ApiClient) => client.post<boolean>(`${ADMIN}/sync`);

export const syncStatus = (client: ApiClient, signal?: AbortSignal) => client.get<SyncStatus>(`${ADMIN}/sync-status`, { signal });

export const driveCheck = (client: ApiClient) => client.post<DriveCheck>(`${ADMIN}/drive-check`);

export const rebuildIndex = (client: ApiClient) => client.post<boolean>(`${ADMIN}/index/rebuild`);

export const retryCertificate = (client: ApiClient, id: string) => client.post<{ requeued: number }>(`${ADMIN}/${id}/retry`);

export const retryFailed = (client: ApiClient, includeStuck: boolean) =>
  client.post<{ requeued: number }>(`${ADMIN}/retry-failed`, undefined, { query: { includeStuck } });

export const updateCertificate = (client: ApiClient, id: string, body: Record<string, string>) =>
  client.patch<CertificateDetail>(`${ADMIN}/${id}`, body);
