// Live check (contract 5): network quality, the audio kept while the connection drops, the plate
// list, the 10-minute idle stop, and the session info limits the server applies.
import type { PlateResult } from '@/features/checks/rules';

export type PingLevel = 'excellent' | 'ok' | 'weak' | 'offline';

/** < 100 ms excellent, < 250 ms OK, otherwise weak (plates may arrive late). */
export function pingQuality(ms: number | null): { level: PingLevel; label: string } {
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

export type LivePlate = PlateResult & { edited?: boolean };

/**
 * A plate from the hub: a new id goes on top; a known id is a correction or replacement
 * (the server sends the same row id) and is updated in place, marked edited.
 */
export function upsertPlate(list: LivePlate[], incoming: PlateResult): LivePlate[] {
  const index = list.findIndex((p) => p.id === incoming.id);
  if (index < 0) return [{ ...incoming }, ...list];
  const next = [...list];
  next[index] = { ...incoming, edited: true };
  return next;
}

/** No plate for this long stops the session (contract 5). */
export const IDLE_STOP_MS = 10 * 60 * 1000;

export function idleRemainingMs(times: { startedAt: number; lastPlateAt: number | null }, now: number): number {
  return Math.max(0, (times.lastPlateAt ?? times.startedAt) + IDLE_STOP_MS - now);
}

export type SessionInfo = { recorderName: string; district: string; street: string; excelSheetName: string };

/** The limits of LiveCheckSessionService.CreateSessionAsync. */
export function sessionInfoProblem(info: SessionInfo): string | null {
  if (info.recorderName.trim().length > 200) return 'اسم المسجل 200 حرف على الأكثر.';
  if (info.district.trim().length > 150) return 'اسم الحي 150 حرفاً على الأكثر.';
  if (info.street.trim().length > 150) return 'اسم الشارع 150 حرفاً على الأكثر.';
  return null;
}
