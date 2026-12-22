// Live-check history (contract 5): session states, search and filters, and the row edit rules the
// server applies (LiveCheckSessionService.UpdateRowAsync).
import { parsePlate, plateError } from '@/lib/plate';

export type SessionStatus = 'Pending' | 'Recording' | 'Uploading' | 'Processing' | 'Completed' | 'Failed' | 'Cancelled';

export type CheckSessionSummary = {
  id: string;
  displayName: string;
  recorderName: string | null;
  status: SessionStatus;
  totalPlates: number;
  matchedCount: number;
  unmatchedCount: number;
  startedAt: string;
  endedAt: string | null;
};

/** One checked plate in the history (LiveCheckLogRowDto). */
export type CheckRow = {
  id: number;
  normalizedPlate: string;
  locationLink: string | null;
  checkedAt: string;
  district: string | null;
  street: string | null;
  recorderName: string | null;
  vehicleType: string | null;
  isMatched: boolean;
};

/** The result of one check (LiveCheckPlateResultDto). */
export type PlateResult = {
  id: number;
  normalizedPlate: string;
  vehicleType: string | null;
  isMatched: boolean;
  locationLink: string | null;
  checkedAt: string;
  bankName: string | null;
  vehicleTypeInCheckFile: string | null;
};

export const SESSION_STATUS: Record<SessionStatus, { label: string; tone: 'default' | 'success' | 'warning' | 'danger' }> = {
  Pending: { label: 'في الانتظار', tone: 'default' },
  Recording: { label: 'قيد التسجيل', tone: 'warning' },
  Uploading: { label: 'جارٍ الرفع', tone: 'warning' },
  Processing: { label: 'قيد المعالجة', tone: 'warning' },
  Completed: { label: 'مكتملة', tone: 'success' },
  Failed: { label: 'فشلت / منقطعة', tone: 'danger' },
  Cancelled: { label: 'ملغاة', tone: 'default' },
};

/** The server refuses edits and deletes while a session still records. */
export const isRunning = (status: SessionStatus) => status === 'Recording';

/** Plates compared the way the server stores them: unified letters, Western digits, no spaces. */
const compact = (text: string) => {
  const plate = parsePlate(text);
  return plate.letters + plate.digits + plate.unknown;
};

export function matchesPlate(normalizedPlate: string, search: string): boolean {
  const term = compact(search);
  return !term || compact(normalizedPlate).includes(term);
}

const contains = (value: string | null, term: string) => Boolean(value && value.toLowerCase().includes(term));

export function filterSessions(sessions: CheckSessionSummary[], search: string): CheckSessionSummary[] {
  const term = search.trim().toLowerCase();
  if (!term) return sessions;
  return sessions.filter((s) => contains(s.displayName, term) || contains(s.recorderName, term));
}

export type PlateFilter = 'all' | 'matched' | 'clean';

export function filterPlates<T extends CheckRow>(rows: T[], search: string, filter: PlateFilter): T[] {
  const term = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'matched' && !r.isMatched) return false;
    if (filter === 'clean' && r.isMatched) return false;
    if (!term) return true;
    return (
      matchesPlate(r.normalizedPlate, term) ||
      contains(r.street, term) ||
      contains(r.district, term) ||
      contains(r.recorderName, term) ||
      contains(r.vehicleType, term)
    );
  });
}

export type EditRowInput = {
  plate: string;
  vehicleType: string;
  district: string;
  street: string;
  recorderName: string;
  /** Apply district and street to every plate of the session. */
  wholeSession: boolean;
};

export function editRowProblem(input: EditRowInput): string | null {
  const plateProblem = plateError(parsePlate(input.plate));
  if (plateProblem) return plateProblem;
  if (input.wholeSession && (!input.district.trim() || !input.street.trim())) {
    return 'أدخل الحي والشارع لتطبيقهما على الجلسة كاملة.';
  }
  if (input.recorderName.trim().length > 200) return 'اسم المسجل 200 حرف على الأكثر.';
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The suggested name for a new data file made from live-check plates (contract 5). */
export function convertDefaultName(date: Date = new Date()): string {
  return `لوحات تشييك ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
