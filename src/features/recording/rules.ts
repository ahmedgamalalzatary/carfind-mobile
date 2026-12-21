// Recording sessions (contract 6): what the server stores, its statuses as the user reads them, and
// the limits of a recording (RecordingSessionService, RecordingSessionConfiguration).
import type { SessionStatus } from '@/features/checks/rules';
import { matchesPlate } from '@/features/checks/rules';

export type TrackingMode = 'Auto' | 'Manual';

/** RecordingSessionSummaryDto */
export type RecordingSummary = {
  id: string;
  displayName: string;
  status: SessionStatus;
  durationSeconds: number | null;
  totalGpsPoints: number;
  totalPlates: number;
  matchedCount: number;
  unmatchedCount: number;
  /** False for a manual check, which has no audio. */
  isRecord: boolean;
  startedAt: string;
};

/** RecordingSessionDetailDto */
export type RecordingDetail = {
  id: string;
  displayName: string;
  district: string;
  street: string;
  excelSheetName: string;
  trackingMode: TrackingMode;
  trackingIntervalSeconds: number;
  status: SessionStatus;
  processingError: string | null;
  totalGpsPoints: number;
  totalPlates: number;
  startedAt: string;
  endedAt: string | null;
  isRecord: boolean;
  recorderName: string | null;
};

/** RecordedPlateRowDto */
export type RecordedPlate = {
  id: number;
  normalizedPlate: string;
  notes: string | null;
  vehicleType: string | null;
  street: string | null;
  district: string | null;
  recordedAt: string;
  locationLink: string | null;
  recorderName: string | null;
  isMatched: boolean;
  bankName: string | null;
  vehicleTypeInCheckFile: string | null;
};

/** RecordingSessionStatusDto, polled after an upload. */
export type RecordingProgress = {
  id: string;
  status: SessionStatus;
  totalPlates: number;
  matchedCount: number;
  processingError: string | null;
};

/** GpsPointDto */
export type GpsPoint = {
  latitude: number;
  longitude: number;
  capturedAt: string;
  accuracyMeters: number | null;
  isManual: boolean;
  /** Where in the audio the point was taken; the server places each plate by it. */
  audioOffsetMs: number | null;
};

export type RecordingInfo = { recorderName: string; district: string; street: string; excelSheetName: string };

export const MAX_RECORDING_MS = 5 * 60_000;
export const LAST_MINUTE_MS = 4 * 60_000;
export const COUNTDOWN_MS = MAX_RECORDING_MS - 30_000;
export const DEFAULT_INTERVAL_SECONDS = 2;
export const DEFAULT_SHEET_NAME = 'ManualCheck';
export const WEAK_ACCURACY_M = 25;
/** The server's request limit (RequestSizeLimit 50,000,000). */
export const MAX_AUDIO_BYTES = 50_000_000;
export const AUDIO_EXTENSIONS = ['m4a', 'aac', 'mp3', 'wav', 'ogg'] as const;

export const ONE_MINUTE_LEFT = 'تبقى دقيقة واحدة على نهاية التسجيل';
export const HALF_MINUTE_LEFT = 'تبقى 30 ثانية فقط على نهاية التسجيل';

const LIMITS: [keyof RecordingInfo, number, string][] = [
  ['recorderName', 200, 'اسم المسجل'],
  ['district', 150, 'الحي'],
  ['street', 150, 'الشارع'],
  ['excelSheetName', 150, 'اسم ورقة Excel'],
];

export function recordingInfoProblem(info: RecordingInfo): string | null {
  if (!info.recorderName.trim()) return 'اكتب اسم المسجل.';
  if (!info.district.trim()) return 'اكتب الحي.';
  if (!info.street.trim()) return 'اكتب الشارع الحالي.';
  for (const [key, max, label] of LIMITS) {
    if (info[key].trim().length > max) return `${label} أطول من ${max} حرفاً.`;
  }
  return null;
}

const REQUIRED: [keyof RecordingInfo, string][] = [
  ['recorderName', 'اسم المسجل'],
  ['district', 'الحي'],
  ['street', 'الشارع'],
];

/** What must be filled in before recording or checking a plate, and is still empty. */
export const missingInfo = (info: RecordingInfo) => REQUIRED.filter(([key]) => !info[key].trim()).map(([, label]) => label);

export type StatusGroup = 'completed' | 'pending' | 'failed';
type Tone = 'default' | 'success' | 'warning' | 'danger';

export const RECORDING_STATUS: Record<SessionStatus, { label: string; tone: Tone; group: StatusGroup }> = {
  Completed: { label: 'تم', tone: 'success', group: 'completed' },
  Processing: { label: 'جارٍ التفريغ', tone: 'warning', group: 'pending' },
  Uploading: { label: 'جارٍ التفريغ', tone: 'warning', group: 'pending' },
  Pending: { label: 'قيد الانتظار', tone: 'default', group: 'pending' },
  Recording: { label: 'قيد الانتظار', tone: 'default', group: 'pending' },
  Failed: { label: 'فشل', tone: 'danger', group: 'failed' },
  Cancelled: { label: 'فشل', tone: 'danger', group: 'failed' },
};

/** The server refuses edits, deletes and a second transcription while it transcribes. */
export const isProcessing = (status: SessionStatus) => status === 'Processing';

export type RecordingFilter = 'all' | StatusGroup;

export function countRecordings(list: RecordingSummary[]): Record<RecordingFilter, number> {
  const counts = { all: list.length, completed: 0, pending: 0, failed: 0 };
  for (const r of list) counts[RECORDING_STATUS[r.status].group] += 1;
  return counts;
}

export function filterRecordings(list: RecordingSummary[], search: string, filter: RecordingFilter): RecordingSummary[] {
  const term = search.trim().toLowerCase();
  return list.filter(
    (r) => (filter === 'all' || RECORDING_STATUS[r.status].group === filter) && (!term || r.displayName.toLowerCase().includes(term)),
  );
}

const contains = (value: string | null, term: string) => Boolean(value && value.toLowerCase().includes(term));

export function filterRecordedPlates(rows: RecordedPlate[], search: string): RecordedPlate[] {
  const term = search.trim().toLowerCase();
  if (!term) return rows;
  return rows.filter((r) => matchesPlate(r.normalizedPlate, term) || contains(r.district, term) || contains(r.street, term));
}

export const isWeakFix = (accuracy: number | null | undefined) => accuracy === null || accuracy === undefined || accuracy > WEAK_ACCURACY_M;

export type TimerCue = 'normal' | 'lastMinute' | 'countdown' | 'over';

export function timerCue(elapsedMs: number): TimerCue {
  if (elapsedMs >= MAX_RECORDING_MS) return 'over';
  if (elapsedMs >= COUNTDOWN_MS) return 'countdown';
  if (elapsedMs >= LAST_MINUTE_MS) return 'lastMinute';
  return 'normal';
}

/** How the phone buzzes with this many seconds left (under 30): every other second, each second, then harder. */
export function countdownBuzz(secondsLeft: number): 'slow' | 'steady' | 'urgent' | null {
  if (secondsLeft <= 5) return 'urgent';
  if (secondsLeft <= 15) return 'steady';
  return secondsLeft % 2 === 0 ? 'slow' : null;
}

const extensionOf = (name: string) => name.split('.').at(-1)?.toLowerCase() ?? '';

export function audioFileProblem(name: string, size: number | null): string | null {
  if (!(AUDIO_EXTENSIONS as readonly string[]).includes(extensionOf(name))) {
    return `صيغة غير مدعومة. المسموح: ${AUDIO_EXTENSIONS.join(', ')}`;
  }
  if (size !== null && size > MAX_AUDIO_BYTES) return 'الملف أكبر من 50 ميجابايت.';
  return null;
}

export const AUDIO_MIME: Record<string, string> = {
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

export const audioMime = (name: string) => AUDIO_MIME[extensionOf(name)] ?? 'audio/mp4';

export const uploadDoneMessage = (plates: number) => `تم تفريغ التسجيل بنجاح واستخراج ${plates} لوحة`;
