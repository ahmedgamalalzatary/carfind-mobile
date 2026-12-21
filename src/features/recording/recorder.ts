// One field recording (contract 6): the microphone, the GPS track with each point's place in the
// audio, the 5-minute limit with its warnings, pause / resume, and an automatic pause during a call.
// The native pieces are passed in, so tests drive it with fakes.
import { countdownBuzz, HALF_MINUTE_LEFT, MAX_RECORDING_MS, ONE_MINUTE_LEFT, timerCue, type GpsPoint, type RecordingInfo, type TrackingMode } from './rules';
import { useRecorderStore } from './store';

export type Fix = { latitude: number; longitude: number; accuracy: number | null; timestamp: number };

export type Recorder = {
  prepare(): Promise<void>;
  /** Starts, or continues after a pause. */
  record(): void;
  pause(): void;
  /** Stops and returns the file, or null when there is none. */
  stop(): Promise<string | null>;
  /** Recorded time so far (pauses not counted). */
  elapsedMs(): number;
  /** How loud the microphone hears now, 0 to 1. */
  level?(): number;
};

export type RecorderDeps = {
  recorder: Recorder;
  tracker: {
    watch(intervalMs: number, onFix: (fix: Fix) => void): Promise<() => void>;
    current(): Promise<Fix | null>;
  };
  calls: { inCall(): boolean };
  background: { start(): void; stop(): void };
  keepAwake: { activate(): void; deactivate(): void };
  alerts: { gentle(): void; countdownPulse(kind: 'start' | 'slow' | 'steady' | 'urgent' | 'end'): void };
  permission(): Promise<boolean>;
  /** Keeps the finished recording on the phone; returns its id in the pending list. */
  save(draft: RecordingDraft): string | Promise<string>;
  /** Deletes the file of a recording the user threw away. */
  drop(uri: string): void;
};

export type RecordingSetup = { info: RecordingInfo; trackingMode: TrackingMode; trackingIntervalSeconds: number };

export type RecordingDraft = RecordingSetup & { uri: string; durationMs: number; points: GpsPoint[]; recordedAt: number };

export const RECORDER_MESSAGES = {
  inCall: 'لا يمكن بدء التسجيل أثناء مكالمة.',
  micPermission: 'يحتاج التسجيل إذن الميكروفون. اسمح به من إعدادات التطبيق.',
  micBusy: 'تعذّر تشغيل الميكروفون. ربما هو مشغول بمكالمة أو تطبيق آخر.',
  callPaused: 'أُوقف التسجيل مؤقتاً بسبب مكالمة، ويُستأنف بعد انتهائها.',
  resumeFailed: 'تعذّر استئناف التسجيل بعد المكالمة. حُفظ ما سُجّل.',
  maxReached: 'انتهت مدة التسجيل (5 دقائق). اختر «تفريغ» أو «حذف».',
  noFile: 'تعذّر حفظ التسجيل على الهاتف.',
  saved: 'حُفظ التسجيل على الهاتف. اختر «تفريغ» أو «حذف».',
  locationFailed: 'تعذّر تحديد الموقع الآن. حاول مرة أخرى.',
} as const;

const TICK_MS = 1000;

export class RecordingController {
  private setup: RecordingSetup | null = null;
  private points: GpsPoint[] = [];
  private stopWatch: (() => void) | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private warned = false;
  private countingDown = false;
  private lastAutoAt = 0;
  private stopping = false;
  /** Bumped by every start and by dispose: a start the screen left behind goes no further. */
  private attempt = 0;

  constructor(private readonly deps: RecorderDeps) {}

  private get store() {
    return useRecorderStore.getState();
  }

  async start(setup: RecordingSetup): Promise<void> {
    if (this.store.status !== 'idle') return;
    if (this.deps.calls.inCall()) throw new Error(RECORDER_MESSAGES.inCall);
    this.store.set({ status: 'starting', notice: null, savedId: null, elapsedMs: 0, points: 0, accuracy: null, pausedByCall: false });
    const mine = ++this.attempt;
    const left = () => mine !== this.attempt;
    try {
      if (!(await this.deps.permission())) throw new Error(RECORDER_MESSAGES.micPermission);
      if (left()) return;
      this.setup = setup;
      this.points = [];
      this.warned = false;
      this.countingDown = false;
      this.lastAutoAt = 0;
      this.stopping = false;
      if (setup.trackingMode === 'Auto') {
        const intervalMs = setup.trackingIntervalSeconds * 1000;
        const stopWatch = await this.deps.tracker.watch(intervalMs, (fix) => {
          // iOS reports by distance, not time: keep one point per interval.
          if (fix.timestamp - this.lastAutoAt < intervalMs - 250) return;
          if (this.addPoint(fix, false)) this.lastAutoAt = fix.timestamp;
        });
        if (left()) {
          stopWatch();
          return;
        }
        this.stopWatch = stopWatch;
      }
      this.deps.background.start();
      this.deps.keepAwake.activate();
      try {
        await this.deps.recorder.prepare();
        if (left()) return;
        this.deps.recorder.record();
      } catch {
        throw new Error(RECORDER_MESSAGES.micBusy);
      }
      this.ticker = setInterval(() => void this.tick(), TICK_MS);
      this.store.set({ status: 'recording' });
    } catch (error) {
      if (left()) return;
      this.release();
      this.store.set({ status: 'idle' });
      throw error;
    }
  }

  pause(byCall = false): void {
    if (this.store.status !== 'recording') return;
    this.deps.recorder.pause();
    this.store.set({
      status: 'paused',
      pausedByCall: byCall,
      elapsedMs: this.deps.recorder.elapsedMs(),
      ...(byCall ? { notice: { tone: 'warning' as const, text: RECORDER_MESSAGES.callPaused } } : {}),
    });
  }

  /** Throws when the recorder cannot continue. */
  resume(): void {
    if (this.store.status !== 'paused') return;
    this.deps.recorder.record();
    this.store.set({ status: 'recording', pausedByCall: false, notice: this.store.pausedByCall ? null : this.store.notice });
  }

  /** Manual tracking: one point here, now. */
  async pin(): Promise<boolean> {
    if (this.store.status !== 'recording' && this.store.status !== 'paused') return false;
    const fix = await this.deps.tracker.current().catch(() => null);
    if (!fix || !this.addPoint(fix, true)) {
      this.store.set({ notice: { tone: 'warning', text: RECORDER_MESSAGES.locationFailed } });
      return false;
    }
    return true;
  }

  async stop(notice: { tone: 'info' | 'warning' | 'success'; text: string } | null = null): Promise<string | null> {
    const { status } = this.store;
    if (this.stopping || (status !== 'recording' && status !== 'paused')) return null;
    this.stopping = true;
    this.store.set({ status: 'stopping' });
    const durationMs = this.deps.recorder.elapsedMs();
    let uri: string | null = null;
    try {
      uri = await this.deps.recorder.stop();
    } catch {
      uri = null;
    }
    this.release();
    const setup = this.setup;
    if (!uri || !setup) {
      this.store.set({ status: 'idle', elapsedMs: 0, pausedByCall: false, notice: { tone: 'danger', text: RECORDER_MESSAGES.noFile } });
      return null;
    }
    let id: string;
    try {
      id = await this.deps.save({ ...setup, uri, durationMs, points: this.points, recordedAt: Date.now() });
    } catch {
      this.store.set({ status: 'idle', elapsedMs: 0, pausedByCall: false, notice: { tone: 'danger', text: RECORDER_MESSAGES.noFile } });
      return null;
    }
    this.store.set({
      status: 'idle',
      elapsedMs: 0,
      pausedByCall: false,
      savedId: id,
      notice: notice ?? { tone: 'success', text: RECORDER_MESSAGES.saved },
    });
    return id;
  }

  /** "حذف" on a paused recording: stop, delete the file, keep nothing. */
  async discard(): Promise<void> {
    const { status } = this.store;
    if (this.stopping || (status !== 'recording' && status !== 'paused')) return;
    this.stopping = true;
    this.store.set({ status: 'stopping' });
    const uri = await this.deps.recorder.stop().catch(() => null);
    this.release();
    if (uri) this.deps.drop(uri);
    this.store.set({ status: 'idle', elapsedMs: 0, points: 0, accuracy: null, pausedByCall: false, notice: null, savedId: null });
  }

  /** The screen went away: stop without losing the recording. */
  dispose(): void {
    if (this.store.status === 'starting') {
      // Still starting (e.g. at the permission prompt): cancel it and release what it took.
      this.attempt += 1;
      this.release();
      this.store.set({ status: 'idle' });
      return;
    }
    void this.stop();
  }

  private addPoint(fix: Fix, isManual: boolean): boolean {
    if (this.store.status !== 'recording' && !(isManual && this.store.status === 'paused')) return false;
    if (fix.latitude === 0 && fix.longitude === 0) return false;
    this.points.push({
      latitude: fix.latitude,
      longitude: fix.longitude,
      capturedAt: new Date(fix.timestamp).toISOString(),
      accuracyMeters: fix.accuracy,
      isManual,
      audioOffsetMs: Math.round(this.deps.recorder.elapsedMs()),
    });
    this.store.set({ points: this.points.length, accuracy: fix.accuracy });
    return true;
  }

  private async tick(): Promise<void> {
    const { status, pausedByCall } = this.store;
    const inCall = this.deps.calls.inCall();
    if (status === 'recording' && inCall) {
      this.pause(true);
      return;
    }
    if (status === 'paused' && pausedByCall && !inCall) {
      try {
        this.resume();
      } catch {
        await this.stop({ tone: 'warning', text: RECORDER_MESSAGES.resumeFailed });
        return;
      }
    }
    if (this.store.status !== 'recording') return;

    const elapsed = this.deps.recorder.elapsedMs();
    this.store.set({ elapsedMs: elapsed });
    const cue = timerCue(elapsed);
    if (cue === 'over') {
      this.deps.alerts.countdownPulse('end');
      await this.stop({ tone: 'info', text: RECORDER_MESSAGES.maxReached });
      return;
    }
    if (cue !== 'normal' && !this.warned) {
      this.warned = true;
      this.deps.alerts.gentle();
      this.store.set({ notice: { tone: 'warning', text: ONE_MINUTE_LEFT } });
    }
    if (cue !== 'countdown') return;
    if (!this.countingDown) {
      this.countingDown = true;
      this.deps.alerts.countdownPulse('start');
      this.store.set({ notice: { tone: 'warning', text: HALF_MINUTE_LEFT } });
      return;
    }
    const buzz = countdownBuzz(Math.ceil((MAX_RECORDING_MS - elapsed) / 1000));
    if (buzz) this.deps.alerts.countdownPulse(buzz);
  }

  private release(): void {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    this.stopWatch?.();
    this.stopWatch = null;
    this.deps.background.stop();
    this.deps.keepAwake.deactivate();
  }
}

