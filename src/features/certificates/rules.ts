// Lease certificates (contract 10): the shapes the backend sends (CertificateDtos.cs), the list
// filters, statuses, and the manual edit's checks (the same as CertificateService.UpdateAsync).
import type { BadgeTone } from '@/components/ui';
import type { CertificateBatch } from '@/features/sorting/rules';
import type { Role } from '@/features/auth/types';

export type { CertificateBatch };

export type CertificateStatus = 'Pending' | 'Processing' | 'Extracted' | 'NeedsReview' | 'Failed' | 'Indexed';

/** CertificateListItemDto */
export type CertificateItem = {
  id: string;
  fileName: string;
  plateDisplay: string | null;
  normalizedPlate: string | null;
  make: string | null;
  model: string | null;
  color: string | null;
  lessor: string | null;
  status: CertificateStatus;
  needsReview: boolean;
  batchNo: number | null;
  addedAt: string;
  driveCreatedAt: string | null;
  isRemovedFromDrive: boolean;
};

/** CertificateDetailDto */
export type CertificateDetail = CertificateItem & {
  provider: string | null;
  plateLetters: string | null;
  plateDigits: string | null;
  statusNote: string | null;
  isManuallyEdited: boolean;
  hasLocalCopy: boolean;
  parentFolderId: string | null;
  driveModifiedAt: string | null;
  fileSize: number | null;
  extractionAttempts: number;
  extractedAt: string | null;
};

export type CertificatePage = { items: CertificateItem[]; pageNumber: number; pageSize: number; totalCount: number };

/** CertificateSystemStatusDto */
export type SystemStatus = {
  driveConfigured: boolean;
  driveState: string;
  driveAccountEmail: string | null;
  lastSyncAt: string | null;
  lastSyncNewFiles: number;
  lastError: string | null;
  latestBatchNo: number;
  pending: number;
  processing: number;
  extracted: number;
  needsReview: number;
  failed: number;
  indexed: number;
  removedFromDrive: number;
  baselinePhase: string;
  baselineCompletedAt: string | null;
};

/** CertificateSyncStatusDto */
export type SyncStatus = {
  baselinePhase: string;
  baselineStartedAt: string | null;
  baselineCompletedAt: string | null;
  extractCutoff: string | null;
  baselineNodesListed: number;
  baselineFilesListed: number;
  baselineFilesInScope: number;
  changesTokenSaved: boolean;
  lastChangesSyncAt: string | null;
  reconcileWatermark: string | null;
  lastRunStartedAt: string | null;
  lastRunFinishedAt: string | null;
  runInProgress: boolean;
  lastRunStats: unknown;
  lastError: string | null;
  lastErrorAt: string | null;
  consecutiveFailures: number;
  driveNodes: number;
  driveNodesInScope: number;
  sharedRoots: number;
  foldersAwaitingScan: number;
  certificatesByStatus: Record<string, number>;
  pendingWaitingRetry: number;
  oldestPendingDiscoveredAt: string | null;
  activeExtractionWorkers: number;
  extractionWorkerLimit: number;
  driveApi: { requests: number; retries: number; throttled: number; failures: number; lastThrottledAt: string | null; lastFailure: string | null };
};

/** CertificateDriveCheckDto */
export type DriveCheck = {
  accountEmail: string | null;
  changesApiAvailable: boolean;
  sharedFolderRoots: number;
  moreSharedFolderRoots: boolean;
  latestPdfs: { driveFileId: string; name: string; createdAt: string | null; parentId: string | null; indexedStatus: string | null }[];
  pendingPdfChangesPeek: number | null;
  errors: string[];
};

export const CERTIFICATE_STATUS: Record<CertificateStatus, { label: string; tone: BadgeTone }> = {
  Pending: { label: 'في الانتظار', tone: 'default' },
  Processing: { label: 'قيد المعالجة', tone: 'warning' },
  Extracted: { label: 'مستخرجة', tone: 'success' },
  NeedsReview: { label: 'تحتاج مراجعة', tone: 'warning' },
  Failed: { label: 'فشلت', tone: 'danger' },
  Indexed: { label: 'مفهرسة (قديمة)', tone: 'default' },
};

export const DRIVE_STATE: Record<string, { label: string; tone: BadgeTone }> = {
  Ok: { label: 'متصل', tone: 'success' },
  NeedsReauth: { label: 'يحتاج إعادة ربط', tone: 'danger' },
  NotConfigured: { label: 'غير مُعد', tone: 'danger' },
  Unknown: { label: 'غير معروف', tone: 'default' },
};

export const BASELINE_PHASE: Record<string, string> = {
  NotStarted: 'لم تبدأ',
  Nodes: 'جارٍ حصر المجلدات',
  Files: 'جارٍ حصر الملفات',
  Completed: 'اكتملت',
};

export type CertificateFilter = 'today' | 'all' | 'batch' | 'extracted';

export const CERTIFICATE_FILTERS: { value: CertificateFilter; label: string }[] = [
  { value: 'today', label: 'اليوم' },
  { value: 'all', label: 'الكل' },
  { value: 'batch', label: 'حسب الدفعة' },
  { value: 'extracted', label: 'المستخرجة' },
];

export const PAGE_SIZE = 20;

export type ListState = { filter: CertificateFilter; batchNo?: number | null; search: string; includeIndexed: boolean; page: number };

/** The query of `GET /api/certificates` (CertificateQueryDto). `tzOffsetMinutes` is the phone's, east of UTC. */
export function certificateQuery(state: ListState, tzOffsetMinutes: number): Record<string, string | number | boolean> {
  const query: Record<string, string | number | boolean> = { pageNumber: state.page, pageSize: PAGE_SIZE };
  if (state.filter === 'batch') {
    if (state.batchNo !== null && state.batchNo !== undefined) query.batchNo = state.batchNo;
    else query.scope = 'latest-batch';
  } else if (state.filter === 'today') {
    query.scope = 'today';
    query.tzOffsetMinutes = tzOffsetMinutes;
  } else query.scope = 'all';
  if (state.filter === 'extracted') query.status = 'Extracted';
  const search = state.search.trim();
  if (search) query.searchTerm = search;
  if (state.includeIndexed) query.includeHistorical = true;
  return query;
}

export const certificateTitle = (c: Pick<CertificateItem, 'plateDisplay'>) => c.plateDisplay?.trim() || 'بدون لوحة مستخرجة';

/** The vehicle line of a card: make / model / colour / lessor that are filled. */
export const vehicleLine = (c: CertificateItem) => [c.make, c.model, c.color, c.lessor].filter((v) => v?.trim()).join(' • ');

/** A safe local name for the PDF, ending in .pdf. */
export function pdfFileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'شهادة';
  return /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
}

/** The share of a batch that is done (everything but pending). */
export const batchProgress = (b: CertificateBatch) => (b.total ? (b.total - b.pending) / b.total : 1);

/** The Drive tools are the super admin's only (the owner's decision); an admin sees what a user sees. */
export const canManageDrive = (role: Role | undefined) => role === 'SuperAdmin';

export type EditForm = {
  plateLetters: string;
  plateDigits: string;
  make: string;
  model: string;
  color: string;
  lessor: string;
  /** Whether the certificate had them, since the server cannot clear them. */
  hadLetters: boolean;
  hadDigits: boolean;
};

export const editFormFrom = (d: CertificateDetail): EditForm => ({
  plateLetters: d.plateLetters ?? '',
  plateDigits: d.plateDigits ?? '',
  make: d.make ?? '',
  model: d.model ?? '',
  color: d.color ?? '',
  lessor: d.lessor ?? '',
  hadLetters: Boolean(d.plateLetters),
  hadDigits: Boolean(d.plateDigits),
});

const LETTERS = /^[ء-ي]{1,3}$/;
const DIGITS = /^[0-9]{1,4}$/;
const letters = (v: string) => v.replace(/\s+/g, '');

export function editProblem(form: EditForm): string | null {
  const l = letters(form.plateLetters);
  const d = form.plateDigits.trim();
  if (!l && form.hadLetters) return 'لا يمكن مسح حروف اللوحة.';
  if (!d && form.hadDigits) return 'لا يمكن مسح أرقام اللوحة.';
  if (l && !LETTERS.test(l)) return 'حروف اللوحة لازم تكون من 1 إلى 3 حروف عربية.';
  if (d && !DIGITS.test(d)) return 'أرقام اللوحة لازم تكون من 1 إلى 4 أرقام.';
  return null;
}

/** UpdateCertificateDto: empty plate parts stay as they are; an empty text field clears it. */
export function editPayload(form: EditForm): Record<string, string> {
  const body: Record<string, string> = {};
  const l = letters(form.plateLetters);
  const d = form.plateDigits.trim();
  if (l) body.plateLetters = l;
  if (d) body.plateDigits = d;
  body.make = form.make.trim();
  body.model = form.model.trim();
  body.color = form.color.trim();
  body.lessor = form.lessor.trim();
  return body;
}
