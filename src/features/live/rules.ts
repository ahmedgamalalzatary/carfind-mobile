// Live check (contract 5): network quality, the audio kept while the connection drops, the plate
// list, the 10-minute idle stop, and the session info limits the server applies.
import type { CheckRow, CheckSessionSummary, PlateResult } from '@/features/checks/rules';
import { parseServerDate } from '@/lib/format';

export type PingLevel = 'checking' | 'excellent' | 'ok' | 'weak' | 'offline';

/** < 100 ms excellent, < 250 ms OK, otherwise weak (plates may arrive late). null: no answer; undefined: not measured yet. */
export function pingQuality(ms: number | null | undefined): { level: PingLevel; label: string } {
  if (ms === undefined) return { level: 'checking', label: 'جارٍ القياس' };
  if (ms === null) return { level: 'offline', label: 'غير متصل' };
  if (ms < 100) return { level: 'excellent', label: 'ممتاز' };
  if (ms < 250) return { level: 'ok', label: 'جيد' };
  return { level: 'weak', label: 'ضعيف' };
}

export const WEAK_NETWORK_HINT = 'الاتصال ضعيف: قد تتأخر نتائج اللوحات قليلاً.';

type NetState = { type: string; isConnected: boolean | null; details?: { cellularGeneration?: string | null } | null };

export function connectionLabel(state: NetState): string {
  if (state.isConnected === false || state.type === 'none') return 'غير متصل';
  if (state.type === 'wifi') return 'واي فاي';
  if (state.type === 'cellular') {
    const generation = state.details?.cellularGeneration;
    return generation ? generation.toUpperCase() : 'بيانات الهاتف';
  }
  if (state.type === 'ethernet') return 'شبكة سلكية';
  return 'متصل';
}

/** About 10 seconds of 200 ms chunks. */
export const BACKLOG_CHUNKS = 50;

/** Audio held while the connection is down, bounded: the oldest is dropped first. */
export class AudioBacklog {
  private chunks: Uint8Array[] = [];
  dropped = 0;

  constructor(private readonly limit = BACKLOG_CHUNKS) {}

  push(chunk: Uint8Array) {
    this.chunks.push(chunk);
    if (this.chunks.length > this.limit) {
      this.chunks.shift();
      this.dropped += 1;
    }
  }

  get size() {
    return this.chunks.length;
  }

  drain(): Uint8Array[] {
    const out = this.chunks;
    this.chunks = [];
    this.dropped = 0;
    return out;
  }
}

/** What the hub does not send with a plate: whose session it is in, and the place typed for it. */
export type PlatePlace = { sessionId?: string; district?: string | null; street?: string | null; recorderName?: string | null };

/** A plate checked on this phone; `at` is when it (or its correction) arrived. */
export type LivePlate = PlateResult & PlatePlace & { edited?: boolean; at?: number };

/** A row of the live table: the server's row, with what only the phone knows. */
export type LiveRow = CheckRow & { sessionId?: string; edited?: boolean; bankName?: string | null; vehicleTypeInCheckFile?: string | null };

/**
 * A plate from the hub: a new id goes on top; a known id is a correction or replacement
 * (the server sends the same row id) and is updated in place, marked edited.
 */
export function upsertPlate(list: LivePlate[], incoming: LivePlate): LivePlate[] {
  const index = list.findIndex((p) => p.id === incoming.id);
  if (index < 0) return [{ ...incoming }, ...list];
  const next = [...list];
  next[index] = { ...incoming, edited: true };
  return next;
}

const newerThan = (plate: LivePlate, askedAt: number | null) => askedAt === null || (plate.at ?? 0) > askedAt;

const toRow = (p: LivePlate): LiveRow => ({ ...p, district: p.district ?? null, street: p.street ?? null, recorderName: p.recorderName ?? null });

const timeOf = (row: LiveRow) => parseServerDate(row.checkedAt)?.getTime() ?? 0;

/**
 * The live table: the server's plates, with those that reached the phone after the list was asked for
 * (`askedAt`, null before the first answer). A plate the newer list no longer has was deleted.
 */
export function mergePlates(live: LivePlate[], server: CheckRow[], askedAt: number | null): LiveRow[] {
  const byId = new Map(live.map((p) => [p.id, p]));
  const fresh = live.filter((p) => newerThan(p, askedAt));
  const freshIds = new Set(fresh.map((p) => p.id));
  const known = server
    .filter((r) => !freshIds.has(r.id))
    .map((r): LiveRow => {
      const mine = byId.get(r.id);
      if (!mine || mine.normalizedPlate !== r.normalizedPlate) return r;
      return { ...r, sessionId: mine.sessionId, edited: mine.edited, bankName: mine.bankName, vehicleTypeInCheckFile: mine.vehicleTypeInCheckFile };
    });
  return [...fresh.map(toRow), ...known]
    .map((row) => ({ row, time: timeOf(row) }))
    .sort((a, b) => b.time - a.time || b.row.id - a.row.id)
    .map(({ row }) => row);
}

/**
 * How many plates were checked and how many are wanted, over all sessions. The server's totals count; a
 * session with plates newer than its list is counted from the phone, which has all of them.
 */
export function countPlates(sessions: CheckSessionSummary[], askedAt: number | null, live: LivePlate[]): { total: number; wanted: number } {
  const running = new Set(live.filter((p) => newerThan(p, askedAt)).map((p) => p.sessionId));
  const mine = live.filter((p) => running.has(p.sessionId));
  const rest = sessions.filter((s) => !running.has(s.id));
  return {
    total: rest.reduce((sum, s) => sum + s.totalPlates, mine.length),
    wanted: rest.reduce((sum, s) => sum + s.matchedCount, mine.filter((p) => p.isMatched).length),
  };
}

/** No plate for this long stops the session (contract 5). */
export const IDLE_STOP_MS = 10 * 60 * 1000;

export function idleRemainingMs(times: { startedAt: number; lastPlateAt: number | null }, now: number): number {
  return Math.max(0, Math.max(times.startedAt, times.lastPlateAt ?? 0) + IDLE_STOP_MS - now);
}

export type SessionInfo = { recorderName: string; district: string; street: string; excelSheetName: string };

/** The limits of LiveCheckSessionService.CreateSessionAsync. */
export function sessionInfoProblem(info: SessionInfo): string | null {
  if (info.recorderName.trim().length > 200) return 'اسم المسجل 200 حرف على الأكثر.';
  if (info.district.trim().length > 150) return 'اسم الحي 150 حرفاً على الأكثر.';
  if (info.street.trim().length > 150) return 'اسم الشارع 150 حرفاً على الأكثر.';
  return null;
}
