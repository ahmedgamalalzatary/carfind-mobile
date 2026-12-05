// Starting a sort (contract 8.3): the job types, the pasted-plates reader, the referral file's sheet
// choices and the form the server binds (ReferralJobsController, ReferralJobService).
import { formatNumber } from '@/lib/format';

import type { CertificateSortResult } from './api';

export type FilterType = 'New' | 'Full';
export type SourceType = 'FileUpload' | 'DirectPaste' | 'Certificates' | 'CheckFile';
export type JobStatus = 'Processing' | 'Completed' | 'Failed';
export type HistoricalColumn = 'VehicleType' | 'Notes' | 'Location' | 'Street' | 'District' | 'RecordedAt' | 'RecorderName';

export const FILTER_TYPES: { value: FilterType; label: string; about: string }[] = [
  { value: 'New', label: 'فرز جديد (موصى به)', about: 'يستبعد اللوحات التي فُرزت من قبل.' },
  { value: 'Full', label: 'فرز كلي', about: 'يفرز كل اللوحات من جديد.' },
];

export const SOURCE_LABELS: Record<SourceType, string> = {
  FileUpload: 'ملف إحالة',
  DirectPaste: 'لوحات ملصقة',
  CheckFile: 'ملف التشييك',
  Certificates: 'دفعة شهادات',
};

export const JOB_STATUS: Record<JobStatus, { label: string; tone: 'warning' | 'success' | 'danger' }> = {
  Processing: { label: 'قيد المعالجة', tone: 'warning' },
  Completed: { label: 'مكتملة', tone: 'success' },
  Failed: { label: 'فشلت', tone: 'danger' },
};

/** The data-file columns shown next to each match (HistoricalDataColumn, in the server's order). */
export const HISTORICAL_COLUMNS: { value: HistoricalColumn; label: string }[] = [
  { value: 'VehicleType', label: 'نوع السيارة' },
  { value: 'Notes', label: 'ملاحظات' },
  { value: 'Location', label: 'الموقع (GPS)' },
  { value: 'Street', label: 'الشارع' },
  { value: 'District', label: 'الحي' },
  { value: 'RecordedAt', label: 'الوقت' },
  { value: 'RecorderName', label: 'المسجل' },
];

/** ReferralJobSummaryDto / ReferralJobStatusDto */
export type ReferralJob = {
  id: string;
  filterType: FilterType;
  sourceType: SourceType;
  status: JobStatus;
  totalReferralPlates: number;
  skippedPlatesCount: number;
  matchedPlatesCount: number;
  unmatchedPlatesCount: number;
  createdAt: string;
};

/** SheetInfoDto */
export type SheetInfo = {
  index: number;
  name: string;
  rowCount: number;
  headers: (string | null)[];
  suggestions: {
    plateColumnIndex: number | null;
    colorColumnHeader: string | null;
    vehicleTypeColumnHeader: string | null;
    modelColumnHeader: string | null;
  };
  headerRowIndex: number;
};

/** CertificateBatchDto */
export type CertificateBatch = {
  batchNo: number;
  createdAt: string;
  total: number;
  extracted: number;
  needsReview: number;
  failed: number;
  pending: number;
  isReady: boolean;
};

const plateKey = (value: string) => value.replace(/\s+/g, '');

/**
 * Pasted plates: one per line or separated by commas (the server splits on lines only, so the text
 * sent has one plate per line). Repeats count once.
 */
export function parsePastedPlates(input: string): { plates: string[]; text: string } {
  const seen = new Set<string>();
  const plates: string[] = [];
  for (const part of input.split(/[\n\r,،]+/)) {
    const plate = part.trim().replace(/\s+/g, ' ');
    if (!plate || seen.has(plateKey(plate))) continue;
    seen.add(plateKey(plate));
    plates.push(plate);
  }
  return { plates, text: plates.join('\n') };
}

export type SheetChoices = {
  selected: number[];
  /** The plate column of each sheet (by sheet index). */
  plateColumn: Record<number, number>;
  referralColumns: string[];
};

/** All sheets, the detected plate column (else the first), and the suggested referral columns. */
export function sheetDefaults(sheets: SheetInfo[]): SheetChoices {
  const referral = new Set<string>();
  for (const s of sheets) {
    for (const header of [s.suggestions.colorColumnHeader, s.suggestions.vehicleTypeColumnHeader, s.suggestions.modelColumnHeader]) {
      if (header && s.headers.includes(header)) referral.add(header);
    }
  }
  return {
    selected: sheets.map((s) => s.index),
    plateColumn: Object.fromEntries(sheets.map((s) => [s.index, s.suggestions.plateColumnIndex ?? 0])),
    referralColumns: [...referral],
  };
}

/** The headers a sheet offers as referral columns (named, and not its plate column). */
export function referralColumnOptions(sheets: SheetInfo[], choices: SheetChoices): string[] {
  const options = new Set<string>();
  for (const s of sheets) {
    if (!choices.selected.includes(s.index)) continue;
    s.headers.forEach((h, i) => {
      if (h && h.trim() && i !== choices.plateColumn[s.index]) options.add(h.trim());
    });
  }
  return [...options];
}

/** CreateReferralJobUploadRequestDto as form fields (ASP.NET binds lists by index). */
export function uploadJobFields(input: SheetChoices & {
  sheets: SheetInfo[];
  historicalColumns: HistoricalColumn[];
  filterType: FilterType;
  password?: string;
}): Record<string, string | number> {
  const fields: Record<string, string | number> = { FilterType: input.filterType };
  if (input.password?.trim()) fields.Password = input.password.trim();
  input.sheets
    .filter((s) => input.selected.includes(s.index))
    .forEach((s, i) => {
      fields[`Sheets[${i}].SheetIndex`] = s.index;
      fields[`Sheets[${i}].PlateColumnIndex`] = input.plateColumn[s.index] ?? 0;
      fields[`Sheets[${i}].HeaderRowIndex`] = s.headerRowIndex;
    });
  input.referralColumns.forEach((c, i) => (fields[`SelectedReferralColumns[${i}]`] = c));
  input.historicalColumns.forEach((c, i) => (fields[`SelectedHistoricalColumns[${i}]`] = c));
  return fields;
}

/** What a certificate batch sort sent (CertificateSortResultDto). */
export function batchSortNote(result: CertificateSortResult): string {
  const skipped = result.skippedWithoutPlate + result.skippedFailed;
  return (
    `أُرسلت ${formatNumber(result.platesSent)} لوحة من الدفعة ${result.batchNo}` +
    (result.duplicatePlates ? ` (${formatNumber(result.duplicatePlates)} مكررة)` : '') +
    (skipped ? `، وتُركت ${formatNumber(skipped)} شهادة بلا لوحة صالحة.` : '.')
  );
}

export const jobDoneMessage = (matched: number, total: number) =>
  `اكتملت معالجة مهمة الفرز بنجاح! تم العثور على ${formatNumber(matched)} لوحة مطابقة من أصل ${formatNumber(total)}`;

export const REFERRAL_EXTENSIONS = ['xlsx', 'xlsm', 'xltx', 'xltm', 'xlsb', 'xls', 'csv'];
const MIME_EXTENSION: Record<string, string> = {
  'text/csv': 'csv',
  'text/comma-separated-values': 'csv',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/**
 * The name a file opened from another app is uploaded under: the server checks the extension, and a
 * shared file often has none (content:// URIs).
 */
export function incomingFileName(uri: string, name: string | null, mimeType: string | null): string {
  const candidates = [name, decodeURIComponent(uri.split('?')[0]!.split('/').at(-1) ?? '')];
  for (const candidate of candidates) {
    const extension = candidate?.split('.').at(-1)?.toLowerCase();
    if (candidate && candidate.includes('.') && extension && REFERRAL_EXTENSIONS.includes(extension)) return candidate;
  }
  return `ملف إحالة.${(mimeType && MIME_EXTENSION[mimeType]) || 'xlsx'}`;
}
