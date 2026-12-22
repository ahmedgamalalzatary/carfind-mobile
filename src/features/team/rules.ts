// The admin's team tools (contract 11): the shapes AdminController and MemberLocationsController
// send, and the checks and filters the screens use.
import type { PermissionKey } from '@/features/account/permissions';
import { MAX_LETTERS, parsePlate } from '@/lib/plate';

/** UserPermissionDto */
export type MemberPermissions = { canManageCheckFiles: boolean; canUploadDataFiles: boolean; canSort: boolean };

/** GroupMemberResponseDto */
export type Member = {
  id: string;
  fullName: string;
  username: string | null;
  email: string;
  isActive: boolean;
  createdAt: string;
  permissions: MemberPermissions;
};

export type MembersPage = { items: Member[]; pageNumber: number; pageSize: number; totalCount: number };

/** UserDataFilePermissionDto */
export type DataFilePermission = { dataFileId: string; fileName: string; grantedByAdminId: string; grantedByAdminName: string; createdAt: string };

export type PlateSource = 'Archive' | 'LiveCheck';

/** MatchedPlateRowDto */
export type MatchedPlateRow = {
  source: PlateSource;
  id: number;
  userId: string;
  userFullName: string;
  recorderName: string | null;
  normalizedPlate: string;
  rawPlate: string;
  vehicleType: string | null;
  district: string | null;
  street: string | null;
  notes: string | null;
  locationLink: string | null;
  recordedAt: string;
  sessionId: string | null;
  appendedToDataFileId: string | null;
};

export type MatchedPage = { items: MatchedPlateRow[]; pageNumber: number; pageSize: number; totalCount: number };

/** MemberLocationDto */
export type MemberLocation = { fullName: string; latitude: number | null; longitude: number | null; isAvailable: boolean };

export const PAGE_SIZE = 20;

/** The server cannot filter by source, so a page holds enough plates for the app's filter to be of use. */
export const PLATES_PAGE = 50;

/** The three switches an admin sets for a member (UpdateUserPermissionDto), and their short names on a card. */
export const MEMBER_PERMISSIONS: (keyof MemberPermissions & PermissionKey)[] = ['canSort', 'canManageCheckFiles', 'canUploadDataFiles'];

export const PERMISSION_SHORT: Record<keyof MemberPermissions, string> = { canSort: 'فرز ومطابقة', canManageCheckFiles: 'ملفات التشييك', canUploadDataFiles: 'ملفات البيانات' };

export const SOURCE_LABELS: Record<PlateSource, string> = { LiveCheck: 'التشييك المباشر', Archive: 'أرشيف التسجيل' };

export const UNAVAILABLE_REASON = 'الجهاز مقفل أو خدمة الموقع غير مفعلة';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** UpdateGroupMemberDto: name required (up to 150), a valid email. */
export function memberProblem(form: { fullName: string; email: string }): string | null {
  const name = form.fullName.trim();
  if (!name) return 'الاسم مطلوب.';
  if (name.length > 150) return 'الاسم لا يزيد عن 150 حرفاً.';
  if (!EMAIL.test(form.email.trim())) return 'البريد الإلكتروني غير صالح.';
  return null;
}

export function sourceCounts(rows: MatchedPlateRow[]): { all: number } & Record<PlateSource, number> {
  return {
    all: rows.length,
    LiveCheck: rows.filter((r) => r.source === 'LiveCheck').length,
    Archive: rows.filter((r) => r.source === 'Archive').length,
  };
}

export const filterBySource = (rows: MatchedPlateRow[], source: PlateSource | 'all') =>
  source === 'all' ? rows : rows.filter((r) => r.source === source);

export function filterDataFiles<T extends { fileName: string }>(files: T[], search: string): T[] {
  const term = search.trim().toLowerCase();
  return term ? files.filter((f) => f.fileName.toLowerCase().includes(term)) : files;
}

/**
 * What is searched for among the matched plates. The server keeps plates as "ابج1234": one typed with spaces, as
 * the app shows it, or with Arabic digits would not be found. Names go as they are.
 */
export function platesTerm(search: string): string {
  const term = search.trim();
  const plate = parsePlate(term);
  const spelled = term.split(/\s+/).every((t) => t.length === 1);
  const isPlate = !plate.unknown && plate.letters.length <= MAX_LETTERS && (spelled || plate.digits.length > 0);
  return isPlate ? plate.letters + plate.digits : term;
}

/** The seconds in the server's "wait N seconds" reply (MemberLocationService). */
export function cooldownSeconds(message: string): number | null {
  const match = /(\d+)/.exec(message);
  return match ? Number(match[1]) : null;
}

export const coordinatesText = (p: { latitude: number; longitude: number }) => `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`;

/** A row's place: district and street that are filled. */
export const placeText = (r: { district: string | null; street: string | null }) => [r.district, r.street].filter((v) => v?.trim()).join(' - ');
