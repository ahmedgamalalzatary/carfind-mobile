// Data files and check files (contract 8.1, 8.2, 2): who may do what, capacity, order, upload checks.
// The access rules copy the backend's PermissionService.CanManageDataFileAsync so the app only offers
// what the server allows.
import type { Permissions, Role } from '@/features/auth/types';
import { formatNumber } from '@/lib/format';

export type ImportStatus = 'Pending' | 'Processing' | 'Completed' | 'Failed';

export type DataFile = {
  id: string;
  fileName: string;
  rowCount: number;
  isActiveForFiltering: boolean;
  sortOrder: number;
  requiresPassword: boolean;
  ownerName: string;
  importStatus: ImportStatus;
  createdAt: string;
};

export type DataFilesHeader = {
  totalFilesCount: number;
  groupTotalRows: number;
  currentUserRows: number;
  groupName: string;
  maxRows: number | null;
  remainingRows: number | null;
};

export type CheckFile = {
  id: string;
  fileName: string;
  totalPlates: number;
  isActive: boolean;
  uploaderName: string;
  createdAt: string;
};

export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  Pending: 'في الانتظار',
  Processing: 'جارٍ المعالجة',
  Completed: 'مكتمل',
  Failed: 'فشل',
};

export const isImporting = (status: ImportStatus) => status === 'Pending' || status === 'Processing';

export type DataFileAccess = {
  /** Uploaded by the signed-in user (the list gives the owner's name only). */
  mine: boolean;
  /** May switch, append, download and delete (backend: CanManageDataFile). */
  canManage: boolean;
  /** Someone else's file: may sort against it, not download or edit. */
  readOnly: boolean;
  /** The admin limited this user's sorting to other files. */
  sortBlocked: boolean;
};

export function dataFileAccess(
  file: DataFile,
  me: { role: Role; fullName: string },
  permissions: Permissions | undefined,
): DataFileAccess {
  const mine = file.ownerName.trim() === me.fullName.trim();
  const canManage =
    me.role === 'SuperAdmin' || me.role === 'Admin' || (Boolean(permissions?.canUploadDataFiles) && mine);
  const allowed = permissions?.sortableDataFileIds ?? [];
  const sortBlocked = me.role === 'User' && allowed.length > 0 && !allowed.includes(file.id);
  return { mine, canManage, readOnly: !canManage, sortBlocked };
}

export type QuotaInfo = { text: string; level: 'ok' | 'low' | 'full' | 'unlimited'; fraction: number };

/** Little left = 10% of the limit or less. */
export function quotaInfo(header: Pick<DataFilesHeader, 'groupTotalRows' | 'maxRows' | 'remainingRows'>): QuotaInfo {
  const used = header.groupTotalRows;
  if (header.maxRows === null || header.maxRows === undefined) {
    return { text: `استهلاك السعة: ${formatNumber(used)} صف (غير محدود)`, level: 'unlimited', fraction: 0 };
  }
  const max = header.maxRows;
  const remaining = header.remainingRows ?? Math.max(0, max - used);
  const level = remaining <= 0 ? 'full' : remaining <= max * 0.1 ? 'low' : 'ok';
  return {
    text: `استهلاك السعة: ${formatNumber(used)} / ${formatNumber(max)} صف`,
    level,
    fraction: max > 0 ? Math.min(1, used / max) : 1,
  };
}

/**
 * The new order after moving one file to place `to` (from 0); null when nothing moves. The files share out the
 * places they already hold: a user's own files must not jump over the ones of others between them.
 */
export function moveFileTo(files: Pick<DataFile, 'id' | 'sortOrder'>[], id: string, to: number): { id: string; sortOrder: number }[] | null {
  const ordered = [...files].sort((a, b) => a.sortOrder - b.sortOrder);
  const from = ordered.findIndex((f) => f.id === id);
  if (from < 0 || to < 0 || to >= ordered.length || to === from) return null;
  const [moved] = ordered.splice(from, 1);
  ordered.splice(to, 0, moved!);
  let last = -Infinity;
  const places = files
    .map((f) => f.sortOrder)
    .sort((a, b) => a - b)
    .map((place) => (last = Math.max(place, last + 1)));
  return ordered.map((f, i) => ({ id: f.id, sortOrder: places[i]! }));
}

/** Where a card dragged by `dy` lands among the cards it may trade places with: it passes one once its middle is crossed. */
export function dropIndex(cards: { top: number; height: number }[], from: number, dy: number): number {
  const held = cards[from];
  if (!held) return from;
  const step = dy > 0 ? 1 : -1;
  let index = from;
  for (let next = cards[index + step]; next; next = cards[index + step]) {
    const middle = next.top + next.height / 2;
    const passed = dy > 0 ? held.top + held.height + dy > middle : held.top + dy < middle;
    if (!passed) break;
    index += step;
  }
  return index;
}

/** The top of every card in a column. */
export function cardTops(heights: number[], gap: number): number[] {
  let top = 0;
  return heights.map((height) => {
    const at = top;
    top += height + gap;
    return at;
  });
}

/** How far each card steps aside while one of the `movable` cards (in order) is held over another's place. */
export function dragShifts(cards: { id: string; height: number }[], movable: string[], gap: number, from: number, to: number): Record<string, number> {
  const order = [...movable];
  order.splice(to, 0, ...order.splice(from, 1));
  const byId = new Map(cards.map((c) => [c.id, c]));
  let place = 0;
  // The fixed cards keep their turn; the movable ones share out the rest.
  const after = cards.map((c) => (movable.includes(c.id) ? byId.get(order[place++]!)! : c));
  const before = cardTops(cards.map((c) => c.height), gap);
  const tops = cardTops(after.map((c) => c.height), gap);
  return Object.fromEntries(cards.map((c, i) => [c.id, tops[after.indexOf(c)]! - before[i]!]));
}

export type UploadRules = { maxBytes: number; extensions: string[] };

const SPREADSHEETS = ['.xlsx', '.xlsm', '.xltx', '.xltm', '.xlsb', '.xls', '.csv'];
/** The server takes requests up to 200,000,000 bytes (DataFilesController), a little under 191 of these megabytes. */
export const DATA_FILE_RULES: UploadRules = { maxBytes: 190 * 1024 * 1024, extensions: SPREADSHEETS };
/** Up to 50,000,000 bytes (CheckFilesController), a little under 48. */
export const CHECK_FILE_RULES: UploadRules = { maxBytes: 47 * 1024 * 1024, extensions: SPREADSHEETS };

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
};

/** Checked before uploading, with the same limits as the server. */
export function checkFileProblem(file: { name: string; size: number | null | undefined }, rules: UploadRules): string | null {
  if (!rules.extensions.includes(extensionOf(file.name))) return 'اختر ملف Excel أو CSV.';
  if (file.size === 0) return 'الملف فارغ.';
  if (file.size && file.size > rules.maxBytes) return `حجم الملف أكبر من ${rules.maxBytes / 1024 / 1024} م.ب.`;
  return null;
}

/** A file name without its extension: "حي الملز.xlsx" → "حي الملز". */
export function baseName(name: string): string {
  const extension = extensionOf(name);
  return extension ? name.slice(0, -extension.length) : name;
}

/** A new name for a file, keeping its extension (the server reads the type from it). */
export function withName(original: string, wanted: string): string {
  const extension = extensionOf(original);
  let base = wanted.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
  if (extension && base.toLowerCase().endsWith(extension)) base = base.slice(0, -extension.length).trim();
  if (!base) return original;
  return `${base}${extension}`;
}

export type CheckFileFilter = 'all' | 'active' | 'disabled';

export function filterCheckFiles(files: CheckFile[], search: string, filter: CheckFileFilter): CheckFile[] {
  const term = search.trim().toLowerCase();
  return files.filter(
    (f) =>
      (filter === 'all' || (filter === 'active' ? f.isActive : !f.isActive)) &&
      (!term || f.fileName.toLowerCase().includes(term) || f.uploaderName.toLowerCase().includes(term)),
  );
}

type NamedBank = { name: string; plateCount: number };

/** A bank's name without what people write differently: spaces, dashes, hamza, taa marbuta. */
const plainName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[\s_\-\u0640\u064B-\u065F]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');

/** The bank in the list that a typed name means, or null for a new one. The server compares names letter by letter. */
export function knownBank<T extends NamedBank>(typed: string, banks: T[]): T | null {
  const wanted = plainName(typed);
  if (!wanted) return null;
  return banks.find((b) => b.name === typed.trim()) ?? banks.find((b) => plainName(b.name) === wanted) ?? null;
}

/** The bank a file is about, by its name; of several, the longest name ("البنك الأهلي" before "الأهلي"). */
export function bankInFileName<T extends NamedBank>(fileName: string, banks: T[]): T | null {
  const name = plainName(baseName(fileName));
  return [...banks].sort((a, b) => b.name.length - a.name.length).find((b) => plainName(b.name) && name.includes(plainName(b.name))) ?? null;
}

export const activeCheckFile = (files: CheckFile[]) => files.find((f) => f.isActive) ?? null;

/** What the app is waiting for after an upload or an append. */
export type WatchedImport = {
  id: string;
  kind: 'upload' | 'append';
  name: string;
  /** For an append: the file before it, since its status stays "Completed" throughout. */
  before?: { rowCount: number; importError: string | null };
};

export type ImportOutcome =
  | { done: false }
  | { done: true; ok: true; rowCount: number; added: number }
  | { done: true; ok: false; error: string | null };

/**
 * An upload ends Completed or Failed. An append (backend DataFileImportJob) keeps the file
 * Completed: success raises the row count, a refusal (e.g. capacity full) only sets importError.
 */
export function importOutcome(
  watched: WatchedImport,
  state: { status: ImportStatus; rowCount: number; importError: string | null },
): ImportOutcome {
  if (watched.kind === 'upload') {
    if (state.status === 'Completed') return { done: true, ok: true, rowCount: state.rowCount, added: state.rowCount };
    if (state.status === 'Failed') return { done: true, ok: false, error: state.importError };
    return { done: false };
  }
  const before = watched.before ?? { rowCount: 0, importError: null };
  if (state.status === 'Failed') return { done: true, ok: false, error: state.importError };
  if (state.rowCount > before.rowCount) {
    return { done: true, ok: true, rowCount: state.rowCount, added: state.rowCount - before.rowCount };
  }
  if (state.importError && state.importError !== before.importError) return { done: true, ok: false, error: state.importError };
  return { done: false };
}
