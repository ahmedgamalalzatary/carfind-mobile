// Live-check diagnostics (owner's plan, 2026-12-31). Android feeds an app exact zeros while a call or another app
// holds the microphone, and nothing told the user: the phone now watches its own audio and Android's view of the
// mic, warns at once, and reports everything to the server (ReportHealth every 5 s, ReportEvent on each change)
// and to a log file on the phone that is uploaded after the session. Pure pieces here; the wiring is in session.ts.

/** What the native module reads from Android (modules/carfind-foreground `diagnostics()`); null where it cannot. */
export type NativeSnapshot = {
  /** Android is feeding this app silence (a call or another app took the mic). */
  silenced: boolean | null;
  /** Recordings running on the phone that this app can see (its own; others show up on some Android versions). */
  recorders: number;
  source: string | null;
  /** builtin_mic, bluetooth_sco, wired_headset, usb_headset, ... */
  device: string | null;
  /** NORMAL, RINGTONE, IN_CALL, IN_COMMUNICATION, CALL_SCREENING */
  mode: string | null;
  saver: boolean;
  idle: boolean;
  thermal: number | null;
  batteryExempt: boolean | null;
  /** active, working_set, frequent, rare, restricted */
  bucket: string | null;
  battery: number | null;
  charging: boolean | null;
  screenOn: boolean | null;
  /** The foreground service that keeps the app alive with the screen locked. */
  serviceAlive: boolean;
};

/** Texts the owner approved on 2026-12-31. */
export const MIC_TEXTS = {
  taken: 'الميكروفون مستخدم من تطبيق آخر أو مكالمة',
  dead: 'الميكروفون لا يلتقط صوتاً — تأكد من السماح للميكروفون',
  restarting: 'جارٍ إعادة تشغيل الميكروفون',
  bluetooth: 'تم التحويل إلى ميكروفون البلوتوث',
} as const;

export const CALL_MODES = new Set(['RINGTONE', 'IN_CALL', 'IN_COMMUNICATION', 'CALL_SCREENING', 'CALL_REDIRECT', 'COMMUNICATION_REDIRECT']);

/**
 * Why the mic hears nothing, as the user is told. Without the phone's view (iOS, an old module) the likely cause is
 * the proven one: another app or a call.
 */
export function micProblemText(snap: Pick<NativeSnapshot, 'silenced' | 'mode'> | null): string {
  if (!snap || snap.silenced || (snap.mode !== null && CALL_MODES.has(snap.mode))) return MIC_TEXTS.taken;
  return MIC_TEXTS.dead;
}

export type ChunkStats = { rmsDb: number; peak: number; zeroPct: number; clipPct: number };

const round1 = (n: number) => Math.round(n * 10) / 10;

function statsOf(sumSquares: number, peak: number, zeros: number, clipped: number, count: number): ChunkStats {
  if (!count) return { rmsDb: -120, peak: 0, zeroPct: 100, clipPct: 0 };
  const rms = Math.sqrt(sumSquares / count) / 32768;
  return {
    rmsDb: rms > 0 ? round1(Math.max(-120, 20 * Math.log10(rms))) : -120,
    peak: Math.round((peak / 32768) * 1000) / 1000,
    zeroPct: round1((zeros / count) * 100),
    clipPct: round1((clipped / count) * 100),
  };
}

const CLIP = 32700;

/** Loudness, exact zeros and clipping of 16 kHz PCM16 samples. */
export function chunkStats(samples: Int16Array): ChunkStats {
  let sum = 0;
  let peak = 0;
  let zeros = 0;
  let clipped = 0;
  for (const s of samples) {
    sum += s * s;
    const a = Math.abs(s);
    if (a > peak) peak = a;
    if (s === 0) zeros += 1;
    else if (a >= CLIP) clipped += 1;
  }
  return statsOf(sum, peak, zeros, clipped, samples.length);
}

/** The audio since the last heartbeat, summed up. */
export class AudioWindow {
  private sum = 0;
  private peak = 0;
  private zeros = 0;
  private clipped = 0;
  private count = 0;

  add(samples: Int16Array) {
    for (const s of samples) {
      this.sum += s * s;
      const a = Math.abs(s);
      if (a > this.peak) this.peak = a;
      if (s === 0) this.zeros += 1;
      else if (a >= CLIP) this.clipped += 1;
    }
    this.count += samples.length;
  }

  take(): ChunkStats & { samples: number } {
    const out = { samples: this.count, ...statsOf(this.sum, this.peak, this.zeros, this.clipped, this.count) };
    this.sum = this.peak = this.zeros = this.clipped = this.count = 0;
    return out;
  }
}

/**
 * Exact-zero audio for `warnMs` = the mic is silenced or dead. Short zero pauses (some phones' noise suppression
 * writes zeros between words) stay under it.
 */
export class ZeroWatch {
  zeroMs = 0;
  private on = false;

  constructor(private readonly warnMs = 3000, private readonly rate = 16_000) {}

  /** 'zero_audio_start' when the run reaches warnMs, 'zero_audio_end' at the first sound after it. */
  push(samples: Int16Array): 'zero_audio_start' | 'zero_audio_end' | null {
    if (samples.some((s) => s !== 0)) {
      const was = this.on;
      this.zeroMs = 0;
      this.on = false;
      return was ? 'zero_audio_end' : null;
    }
    this.zeroMs = Math.round(this.zeroMs + (samples.length * 1000) / this.rate);
    if (!this.on && this.zeroMs >= this.warnMs) {
      this.on = true;
      return 'zero_audio_start';
    }
    return null;
  }

  get active() {
    return this.on;
  }
}

export type DiagEvent = { kind: string; data: Record<string, unknown> };

/** What changed between two native snapshots, as ReportEvent kinds. */
export function snapshotEvents(prev: NativeSnapshot | null, next: NativeSnapshot): DiagEvent[] {
  if (!prev) return [];
  const out: DiagEvent[] = [];
  if (!!prev.silenced !== !!next.silenced)
    out.push({ kind: next.silenced ? 'mic_silenced' : 'mic_unsilenced', data: { recorders: next.recorders, mode: next.mode } });
  if (prev.mode !== next.mode) out.push({ kind: 'audio_mode', data: { mode: next.mode, from: prev.mode } });
  if (prev.device !== next.device) out.push({ kind: 'input_device', data: { device: next.device, from: prev.device } });
  if (prev.saver !== next.saver) out.push({ kind: 'power_saver', data: { on: next.saver } });
  if (prev.idle !== next.idle) out.push({ kind: 'idle_mode', data: { on: next.idle } });
  if (prev.screenOn !== next.screenOn) out.push({ kind: 'screen', data: { on: next.screenOn } });
  if (prev.serviceAlive !== next.serviceAlive) out.push({ kind: next.serviceAlive ? 'service_started' : 'service_stopped', data: {} });
  if (prev.bucket !== next.bucket) out.push({ kind: 'standby_bucket', data: { bucket: next.bucket, from: prev.bucket } });
  return out;
}

export const isBluetooth = (device: string | null | undefined) => !!device && /blue|ble_|^bt/i.test(device);

/** A v4 UUID for the phone's own session id (the log file name; sent to the server at start). */
export function newClientSessionId(): string {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return random;
  const hex = [...Array(32)].map(() => Math.floor(Math.random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16]!, 16) & 3) | 8).toString(16);
  const h = hex.join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const LOG_KEEP_FILES = 30;
export const LOG_KEEP_MS = 7 * 24 * 3600 * 1000;

/** Which phone logs to delete: older than 7 days, or past the newest 30. */
export function pruneLogs(files: { name: string; modified: number }[], now: number): string[] {
  const sorted = [...files].sort((a, b) => b.modified - a.modified);
  return sorted.filter((f, i) => i >= LOG_KEEP_FILES || now - f.modified > LOG_KEEP_MS).map((f) => f.name);
}
