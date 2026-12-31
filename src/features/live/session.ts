// One live-check session over the hub `/hubs/live-check` (backend LiveCheckHub):
//   StartSession → SendAudioChunk* + UpdateLocation* → StopSession
//   SessionStarted, PlateChecked, SessionStopped, AiDisconnected {message}, Error {message},
//   SessionNotActive {message}: audio came for a session the server no longer has
// The server finalizes a session when the connection drops, so after a reconnect a new session is
// started and the audio held meanwhile is sent to it.
// Diagnostics (owner's plan, 2026-12-31): StartSessionWithClient (the old StartSession when the server lacks it),
// ReportHealth every 5 s, ReportEvent on each change, LiveWarning {code} from the server, and a phone log.
import type { PlateResult } from '@/features/checks/rules';
import { alerts } from '@/lib/alerts';

import {
  AudioWindow,
  isBluetooth,
  MIC_TEXTS,
  micProblemText,
  newClientSessionId,
  snapshotEvents,
  ZeroWatch,
  type NativeSnapshot,
} from './diagnostics';
import { loudness, PcmChunker, toBase64, toMono16k } from './pcm';
import { AudioBacklog, idleRemainingMs, type SessionInfo } from './rules';
import { useLiveStore } from './store';

/** The part of @microsoft/signalr's HubConnection the session uses. */
export type Hub = {
  start(): Promise<void>;
  stop(): Promise<void>;
  invoke(method: string, ...args: unknown[]): Promise<unknown>;
  send(method: string, ...args: unknown[]): Promise<void>;
  on(event: string, handler: (...args: never[]) => void): void;
  onreconnecting(handler: (error?: Error) => void): void;
  onreconnected(handler: (connectionId?: string) => void): void;
  onclose(handler: (error?: Error) => void): void;
};

export type AudioSource = {
  /** Starts the microphone; buffers are PCM16 at the given rate and channel count. */
  start(onBuffer: (data: ArrayBuffer, sampleRate: number, channels: number) => void): Promise<void>;
  stop(): void;
};

export type LocationSource = {
  /** Calls back with each new position; returns the stop function. */
  watch(onFix: (latitude: number, longitude: number) => void): Promise<() => void>;
};

export type LiveDeps = {
  createHub: () => Hub;
  audio: AudioSource;
  location: LocationSource;
  /** Keeps the app alive with the screen locked (Android foreground service). */
  background: { start(): void; stop(): void };
  keepAwake: { activate(): Promise<void> | void; deactivate(): Promise<void> | void };
  /** Why the microphone cannot be taken now (a call, a running recording), or null. */
  busy?: () => string | null;
  now?: () => number;
  /** The phone's view for diagnostics; without it the session still runs and reports what it can. */
  diagnostics?: DiagnosticsDeps;
};

/** One JSONL file per phone session; `close` hands it over for upload with the server sessions it covered. */
export type PhoneLog = {
  open(clientSessionId: string): void;
  write(kind: string, data: unknown): void;
  close(sessionIds: string[]): void;
};

export type DiagnosticsDeps = {
  snapshot(): NativeSnapshot | null;
  /** app, build, device, android, sdk, permissions...: sent once at the start. */
  client(): Record<string, unknown>;
  appState?(): string;
  network?(): string | null;
  log?: PhoneLog;
};

export const START_TIMEOUT_MS = 15_000;
export const HEARTBEAT_MS = 5_000;
/** No buffer from the recorder for this long while running: it stopped, restart it (3 times at most). */
export const RECORDER_STALL_MS = 2_000;
const RECORDER_RESTARTS = 3;
const TICK_MS = 1_000;
const PENDING_REPORTS = 200;
/** The server takes up to 9 s to collect the AI's last plates and close before it answers a stop. */
export const STOP_TIMEOUT_MS = 15_000;
const IDLE_CHECK_MS = 15_000;

export const LIVE_MESSAGES = {
  startTimeout: 'تأخر بدء الجلسة أكثر من 15 ثانية. تأكد من الاتصال وحاول مرة أخرى.',
  startFailed: 'تعذّر بدء جلسة التشييك. حاول مرة أخرى.',
  micBusy: 'تعذّر تشغيل الميكروفون. ربما هو مشغول بمكالمة أو تطبيق آخر.',
  reconnecting: 'انقطع الاتصال. نحاول إعادة الاتصال، والصوت محفوظ مؤقتاً.',
  resumed: 'عاد الاتصال وبدأت جلسة جديدة. الجلسة السابقة محفوظة في السجل.',
  lost: 'تعذّر إعادة الاتصال بالخادم، فتوقفت الجلسة. اللوحات التي وصلت محفوظة.',
  aiReopening: 'انقطعت خدمة التعرف على اللوحات. نفتح جلسة جديدة تلقائياً، والصوت محفوظ مؤقتاً.',
  reopening: 'انتهت الجلسة على الخادم. نفتح جلسة جديدة تلقائياً، والصوت محفوظ مؤقتاً.',
  aiDisconnected: 'انقطعت خدمة التعرف على اللوحات. اللوحات التي وصلت محفوظة، ويمكنك بدء جلسة جديدة.',
  idleStopped: 'توقفت الجلسة تلقائياً بعد 10 دقائق بدون أي لوحة.',
} as const;

type Started = { sessionId: string; displayName: string };

export class LiveSession {
  private hub: Hub | null = null;
  private info: SessionInfo | null = null;
  private chunker = new PcmChunker();
  private backlog = new AudioBacklog();
  private connected = false;
  private stopWatch: (() => void) | null = null;
  private idleTimer: ReturnType<typeof setInterval> | null = null;
  private waitingStart: { resolve: (s: Started) => void; reject: (e: Error) => void } | null = null;
  private waitingStop: (() => void) | null = null;
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Bumped by every start and teardown. Work that resumes after an await checks it, so a start or
   * reconnect overtaken by a stop never turns resources back on or tears down a newer session.
   */
  private attempt = 0;
  /** A session was reopened after a drop and no plate came since: a second drop ends it. */
  private reopened = false;
  private heard = 0;
  private readonly now: () => number;

  // Diagnostics of the running phone session (reset by start).
  private clientSessionId = '';
  private serverSessions: string[] = [];
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private ticks = 0;
  private seq = 0;
  private counters = { buffers: 0, chunks: 0, sent: 0, bytes: 0, reconnects: 0, restarts: 0 };
  private lastBufferAt: number | null = null;
  private restarting = false;
  private recorderFailed = false;
  private window = new AudioWindow();
  private zeros = new ZeroWatch();
  private snap: NativeSnapshot | null = null;
  private serverZero = false;
  /** The notice the diagnostics put up, so they only ever clear their own. */
  private micNotice: string | null = null;
  private pending: [string, string][] = [];

  constructor(private readonly deps: LiveDeps) {
    this.now = deps.now ?? Date.now;
  }

  private get store() {
    return useLiveStore.getState();
  }

  /** How loud the microphone hears now, 0 to 1. */
  level = () => this.heard;

  /** Connects and starts a session. Rejects with an Arabic message when it cannot. */
  async start(info: SessionInfo): Promise<void> {
    if (this.hub) return;
    const busy = this.deps.busy?.();
    if (busy) throw new Error(busy);
    const mine = ++this.attempt;
    this.reopened = false;
    const current = () => mine === this.attempt;
    this.info = info;
    this.resetDiagnostics();
    const store = this.store;
    // A new session starts on a clear screen; the last one's plates are in the history.
    store.clearPlates();
    store.setNotice(null);
    store.setStatus('connecting');

    const hub = this.deps.createHub();
    this.hub = hub;
    this.listen(hub);
    try {
      await hub.start();
      this.connected = true;
      const started = await this.startOnServer(hub);
      if (!current()) return;
      this.serverStarted(started);
      this.store.sessionStarted({ id: started.sessionId, displayName: started.displayName }, this.now());
    } catch (error) {
      // Stopped meanwhile: that stop already cleaned up, maybe for a newer session.
      if (!current()) return;
      await this.teardown();
      this.store.ended();
      throw error instanceof Error ? error : new Error(LIVE_MESSAGES.startFailed);
    }

    try {
      await this.deps.audio.start((data, rate, channels) => this.onAudio(data, rate, channels));
    } catch (error) {
      if (!current()) return;
      // The audio source words its own refusals (e.g. no permission); anything else means busy.
      const text = error instanceof Error && /[؀-ۿ]/.test(error.message) ? error.message : LIVE_MESSAGES.micBusy;
      await this.stop();
      this.store.setNotice({ tone: 'danger', text });
      throw new Error(text);
    }
    if (!current()) {
      // The microphone came up after the session ended (e.g. during its permission prompt).
      this.deps.audio.stop();
      return;
    }
    this.deps.background.start();
    void this.deps.keepAwake.activate();
    const stopWatch = await this.deps.location
      .watch((lat, lng) => {
        if (this.connected) void this.hub?.send('UpdateLocation', lat, lng).catch(() => undefined);
      })
      .catch(() => null);
    if (!current()) {
      stopWatch?.();
      return;
    }
    this.stopWatch = stopWatch;
    this.idleTimer = setInterval(() => this.checkIdle(), IDLE_CHECK_MS);
    this.snap = this.readSnapshot();
    this.tickTimer = setInterval(() => this.tick(), TICK_MS);
  }

  /** "إنهاء": stops the microphone, waits for the last plates, then closes. */
  async stop(): Promise<void> {
    const hub = this.hub;
    if (!hub) return;
    const mine = this.attempt;
    // Between two sessions the server has nothing to finish.
    const listening = this.connected && this.store.status === 'running';
    this.store.setStatus('stopping');
    this.deps.audio.stop();
    const last = this.chunker.flush();
    try {
      if (listening) {
        // SignalR keeps the order of sends, so the last audio still goes before the stop. Nothing is
        // awaited but the answer, and the timeout bounds the whole wait.
        if (last) void hub.send('SendAudioChunk', toBase64(last)).catch(() => undefined);
        await new Promise<void>((resolve) => {
          this.waitingStop = resolve;
          setTimeout(resolve, STOP_TIMEOUT_MS);
          void hub.invoke('StopSession').catch(() => undefined);
        });
      }
    } finally {
      // Already ended another way (AI dropped, connection lost) and maybe restarted: leave it.
      if (mine === this.attempt) {
        await this.teardown();
        this.store.ended();
      }
    }
  }

  private startOnServer(hub: Hub): Promise<Started> {
    const info = this.info!;
    return new Promise<Started>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waitingStart = null;
        reject(new Error(LIVE_MESSAGES.startTimeout));
      }, START_TIMEOUT_MS);
      this.startTimer = timer;
      this.waitingStart = {
        resolve: (s) => {
          clearTimeout(timer);
          resolve(s);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      };
      const args = [blank(info.recorderName), blank(info.district), blank(info.street), blank(info.excelSheetName)];
      const client = JSON.stringify({ clientSessionId: this.clientSessionId, ...this.clientInfo() });
      hub
        .invoke('StartSessionWithClient', ...args, client)
        // A server from before the diagnostics: the same start, without the phone's info.
        .catch((error: unknown) => {
          if (missingMethod(error)) return hub.invoke('StartSession', ...args);
          throw error;
        })
        .catch((error: unknown) => this.waitingStart?.reject(new Error(serverText(error) ?? LIVE_MESSAGES.startFailed)));
    });
  }

  /** Only the current connection counts: one left behind for a fresh one still closes. */
  private listen(hub: Hub) {
    const left = () => hub !== this.hub;

    hub.on('SessionStarted', ((payload: { sessionId: string; displayName: string }) => {
      const waiting = this.waitingStart;
      this.waitingStart = null;
      waiting?.resolve({ sessionId: payload.sessionId, displayName: payload.displayName });
    }) as (...args: never[]) => void);

    hub.on('PlateChecked', ((plate: PlateResult) => {
      if (left()) return;
      this.reopened = false;
      const info = this.info;
      const wasWanted = this.store.wanted.some((p) => p.id === plate.id);
      this.store.plateChecked(plate, this.now(), {
        sessionId: this.store.session?.id,
        district: blank(info?.district ?? ''),
        street: blank(info?.street ?? ''),
        recorderName: blank(info?.recorderName ?? ''),
      });
      if (plate.isMatched) void alerts.wanted();
      else if (wasWanted && !this.store.wanted.length) alerts.stop();
      this.report('plate_received', { id: plate.id, plate: plate.normalizedPlate, matched: plate.isMatched });
    }) as (...args: never[]) => void);

    hub.on('SessionStopped', (() => {
      this.log('session_stopped_server', {});
      this.waitingStop?.();
      this.waitingStop = null;
    }) as (...args: never[]) => void);

    // The server's mic and audio warnings (AI: exact zeros / stalls; backend: no audio from the phone).
    hub.on('LiveWarning', ((warning: { code?: string; message?: string | null; source?: string; sinceMs?: number | null; seconds?: number | null }) => {
      if (left()) return;
      this.log('live_warning', warning);
      if (warning?.code === 'audio_zero') {
        this.serverZero = true;
        if (!this.micNotice) this.showMic('warning', this.snap ? micProblemText(this.snap) : warning.message || MIC_TEXTS.taken);
      } else if (warning?.code === 'audio_back') {
        this.serverZero = false;
        this.clearMicIfFine();
      }
    }) as (...args: never[]) => void);

    hub.on('AiDisconnected', (() => {
      if (left()) return;
      this.log('ai_disconnected', {});
      if (this.store.status === 'running' && !this.reopened) void this.reopen(LIVE_MESSAGES.aiReopening, LIVE_MESSAGES.aiDisconnected);
      else this.endWith('danger', LIVE_MESSAGES.aiDisconnected);
    }) as (...args: never[]) => void);

    hub.on('SessionNotActive', (() => {
      // While starting, resuming or stopping, audio may cross the change on its way: nothing is lost.
      if (left() || this.store.status !== 'running') return;
      this.log('session_not_active', {});
      if (this.reopened) this.lose();
      else void this.reopen(LIVE_MESSAGES.reopening, LIVE_MESSAGES.lost);
    }) as (...args: never[]) => void);

    hub.on('Error', ((payload?: { message?: string }) => {
      if (left()) return;
      const text = payload?.message || LIVE_MESSAGES.startFailed;
      this.log('server_error', { message: text });
      if (this.waitingStart) {
        const waiting = this.waitingStart;
        this.waitingStart = null;
        waiting.reject(new Error(text));
      } else {
        this.store.setNotice({ tone: 'danger', text });
      }
    }) as (...args: never[]) => void);

    hub.onreconnecting((error) => {
      if (left()) return;
      this.connected = false;
      this.counters.reconnects += 1;
      this.log('hub_state', { state: 'reconnecting', error: error?.message ?? null });
      if (this.store.status === 'running') {
        this.store.setStatus('reconnecting');
        this.store.setNotice({ tone: 'warning', text: LIVE_MESSAGES.reconnecting });
      }
    });

    hub.onreconnected(() => {
      if (left()) return;
      this.connected = true;
      this.log('hub_state', { state: 'connected' });
      if (this.store.status !== 'reconnecting') return;
      const mine = this.attempt;
      // The server finalized the old session when the connection dropped: start a new one.
      this.startOnServer(hub).then(
        (started) => {
          if (mine === this.attempt) this.resumeWith(hub, started);
        },
        () => {
          if (mine === this.attempt) this.lose();
        },
      );
    });

    hub.onclose((error) => {
      if (left()) return;
      this.connected = false;
      this.log('hub_state', { state: 'closed', error: error?.message ?? null });
      if (this.store.status === 'running' || this.store.status === 'reconnecting') this.lose();
    });
  }

  private lose() {
    this.endWith('danger', LIVE_MESSAGES.lost);
  }

  /** The session ended by itself: the driver, eyes on the road, feels it. */
  private endWith(tone: 'warning' | 'danger', text: string) {
    alerts.sessionEnded();
    this.store.setNotice({ tone, text });
    void this.teardown().then(() => this.store.ended());
  }

  private resumeWith(hub: Hub, started: Started) {
    this.serverStarted(started);
    this.store.sessionStarted({ id: started.sessionId, displayName: started.displayName }, this.now());
    this.store.setNotice({ tone: 'info', text: LIVE_MESSAGES.resumed });
    this.micNotice = null;
    for (const chunk of this.backlog.drain()) void hub.send('SendAudioChunk', toBase64(chunk)).catch(() => undefined);
    // Reports made while the server had no session for this phone.
    const pending = this.pending;
    this.pending = [];
    for (const [kind, json] of pending) void hub.send('ReportEvent', kind, json).catch(() => undefined);
  }

  /**
   * The AI service or the server's session dropped: one new session, the microphone still running. On a fresh
   * connection, so nothing the server still clears for the old one can take the new session with it.
   */
  private async reopen(meanwhile: string, failed: string) {
    const mine = this.attempt;
    const current = () => mine === this.attempt && this.store.status === 'reconnecting';
    const old = this.hub;
    this.reopened = true;
    this.connected = false;
    this.store.setStatus('reconnecting');
    this.store.setNotice({ tone: 'warning', text: meanwhile });
    const hub = this.deps.createHub();
    this.hub = hub;
    this.listen(hub);
    void old?.stop().catch(() => undefined);
    try {
      await hub.start();
      if (!current()) return void hub.stop().catch(() => undefined);
      this.connected = true;
      const started = await this.startOnServer(hub);
      if (current()) this.resumeWith(hub, started);
    } catch {
      if (current()) this.endWith('danger', failed);
    }
  }

  private onAudio(data: ArrayBuffer, sampleRate: number, channels: number) {
    const samples = toMono16k(new Int16Array(data), sampleRate, channels);
    this.heard = loudness(samples);
    this.counters.buffers += 1;
    this.lastBufferAt = this.now();
    if (this.micNotice === MIC_TEXTS.restarting || this.micNotice === LIVE_MESSAGES.micBusy) {
      this.recorderFailed = false;
      this.clearMic();
    }
    this.window.add(samples);
    const zero = this.zeros.push(samples);
    if (zero) {
      this.report(zero, { zeroMs: this.zeros.zeroMs });
      if (zero === 'zero_audio_start') this.showMic('warning', micProblemText(this.snap));
      else this.clearMicIfFine();
    }
    for (const chunk of this.chunker.push(samples)) {
      this.counters.chunks += 1;
      if (this.connected && this.store.status === 'running') {
        this.counters.sent += 1;
        this.counters.bytes += chunk.byteLength;
        void this.hub?.send('SendAudioChunk', toBase64(chunk)).catch(() => this.backlog.push(chunk));
      } else {
        this.backlog.push(chunk);
      }
    }
  }

  // ---------------------------------------------------------------- diagnostics

  private resetDiagnostics() {
    this.clientSessionId = newClientSessionId();
    this.serverSessions = [];
    this.ticks = 0;
    this.seq = 0;
    this.counters = { buffers: 0, chunks: 0, sent: 0, bytes: 0, reconnects: 0, restarts: 0 };
    this.lastBufferAt = null;
    this.restarting = false;
    this.recorderFailed = false;
    this.window = new AudioWindow();
    this.zeros = new ZeroWatch();
    this.snap = null;
    this.serverZero = false;
    this.micNotice = null;
    this.pending = [];
    try {
      this.deps.diagnostics?.log?.open(this.clientSessionId);
    } catch {
      // The log is a help, never a reason to fail.
    }
    this.log('client_info', { clientSessionId: this.clientSessionId, ...this.clientInfo() });
  }

  private clientInfo(): Record<string, unknown> {
    try {
      return this.deps.diagnostics?.client() ?? {};
    } catch {
      return {};
    }
  }

  private readSnapshot(): NativeSnapshot | null {
    try {
      return this.deps.diagnostics?.snapshot() ?? null;
    } catch {
      return null;
    }
  }

  private serverStarted(started: Started) {
    if (!this.serverSessions.includes(started.sessionId)) this.serverSessions.push(started.sessionId);
    this.log('session_started', { sessionId: started.sessionId, clientSessionId: this.clientSessionId });
  }

  private log(kind: string, data: unknown) {
    try {
      this.deps.diagnostics?.log?.write(kind, data);
    } catch {
      // Never let the log break a check.
    }
  }

  /** A change worth knowing at once: to the server (or held until it has a session again) and the phone log. */
  private report(kind: string, data: Record<string, unknown>) {
    this.log(kind, data);
    const json = JSON.stringify({ t: this.now(), ...data });
    if (this.connected && this.store.status === 'running' && this.hub) {
      void this.hub.send('ReportEvent', kind, json).catch(() => undefined);
    } else {
      this.pending.push([kind, json]);
      if (this.pending.length > PENDING_REPORTS) this.pending.shift();
    }
  }

  private showMic(tone: 'warning' | 'danger' | 'info', text: string) {
    if (this.micNotice !== text && tone !== 'info') alerts.micLost?.();
    this.micNotice = text;
    this.store.setNotice({ tone, text });
    this.log('warning_shown', { text });
  }

  private clearMic() {
    if (this.micNotice && this.store.notice?.text === this.micNotice) this.store.setNotice(null);
    this.micNotice = null;
  }

  /** The mic warning goes only when nothing says the mic is still lost. */
  private clearMicIfFine() {
    if (this.zeros.active || this.serverZero || this.snap?.silenced) return;
    if (this.micNotice === MIC_TEXTS.taken || this.micNotice === MIC_TEXTS.dead) this.clearMic();
  }

  private tick() {
    const status = this.store.status;
    if (status !== 'running' && status !== 'reconnecting') return;
    const next = this.readSnapshot();
    if (next) {
      for (const event of snapshotEvents(this.snap, next)) {
        this.report(event.kind, event.data);
        if (event.kind === 'mic_silenced') this.showMic('warning', MIC_TEXTS.taken);
        if (event.kind === 'input_device' && isBluetooth(next.device) && !this.micNotice) this.showMic('info', MIC_TEXTS.bluetooth);
      }
      const unsilenced = this.snap?.silenced && !next.silenced;
      this.snap = next;
      if (unsilenced) this.clearMicIfFine();
    }
    if (status === 'running' && this.lastBufferAt !== null && !this.restarting && this.now() - this.lastBufferAt >= RECORDER_STALL_MS) {
      void this.restartRecorder();
    }
    this.ticks += 1;
    if (this.ticks % (HEARTBEAT_MS / TICK_MS) === 0) this.heartbeat();
  }

  private async restartRecorder() {
    const lastBufferAgoMs = this.lastBufferAt === null ? null : this.now() - this.lastBufferAt;
    if (this.counters.restarts >= RECORDER_RESTARTS) {
      if (!this.recorderFailed) {
        this.recorderFailed = true;
        this.report('recorder_failed', { restarts: this.counters.restarts, lastBufferAgoMs });
        this.showMic('danger', LIVE_MESSAGES.micBusy);
      }
      return;
    }
    const mine = this.attempt;
    this.restarting = true;
    this.counters.restarts += 1;
    this.report('recorder_restart', { n: this.counters.restarts, lastBufferAgoMs });
    this.showMic('warning', MIC_TEXTS.restarting);
    try {
      this.deps.audio.stop();
    } catch {
      // Already stopped.
    }
    try {
      await this.deps.audio.start((data, rate, channels) => this.onAudio(data, rate, channels));
    } catch (error) {
      if (mine === this.attempt) this.report('recorder_restart_failed', { n: this.counters.restarts, error: error instanceof Error ? error.message : String(error) });
    } finally {
      if (mine === this.attempt) {
        this.restarting = false;
        this.lastBufferAt = this.now();
      }
    }
  }

  private heartbeat() {
    this.seq += 1;
    const s = this.snap;
    const status = this.store.status;
    const beat = {
      v: 1,
      seq: this.seq,
      t: this.now(),
      clientSessionId: this.clientSessionId,
      sessionId: this.store.session?.id ?? null,
      rec: {
        buffers: this.counters.buffers,
        chunks: this.counters.chunks,
        lastBufferAgoMs: this.lastBufferAt === null ? null : this.now() - this.lastBufferAt,
        restarts: this.counters.restarts,
      },
      send: {
        sent: this.counters.sent,
        bytes: this.counters.bytes,
        backlog: this.backlog.size,
        dropped: this.backlog.dropped,
        hub: this.connected ? 'connected' : status === 'reconnecting' ? 'reconnecting' : 'disconnected',
        reconnects: this.counters.reconnects,
      },
      audio5s: this.window.take(),
      mic: { silenced: s?.silenced ?? null, source: s?.source ?? null, device: s?.device ?? null, mode: s?.mode ?? null, recorders: s?.recorders ?? null },
      app: { state: this.appState(), screen: s?.screenOn ?? null, serviceAlive: s?.serviceAlive ?? null },
      power: {
        saver: s?.saver ?? null,
        idle: s?.idle ?? null,
        bucket: s?.bucket ?? null,
        thermal: s?.thermal ?? null,
        battery: s?.battery ?? null,
        charging: s?.charging ?? null,
        exempt: s?.batteryExempt ?? null,
      },
      net: { type: this.networkType() },
    };
    this.log('health', beat);
    if (this.connected && status === 'running' && this.hub) void this.hub.send('ReportHealth', JSON.stringify(beat)).catch(() => undefined);
  }

  private appState(): string | null {
    try {
      return this.deps.diagnostics?.appState?.() ?? null;
    } catch {
      return null;
    }
  }

  private networkType(): string | null {
    try {
      return this.deps.diagnostics?.network?.() ?? null;
    } catch {
      return null;
    }
  }

  private checkIdle() {
    const { startedAt, lastPlateAt, status } = this.store;
    if (status !== 'running' || startedAt === null) return;
    if (idleRemainingMs({ startedAt, lastPlateAt }, this.now()) === 0) {
      alerts.sessionEnded();
      void this.stop().then(() => this.store.setNotice({ tone: 'warning', text: LIVE_MESSAGES.idleStopped }));
    }
  }

  private async teardown() {
    this.attempt += 1;
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = null;
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    if (this.clientSessionId) {
      this.log('session_stopped', { ...this.counters, sessions: this.serverSessions });
      try {
        this.deps.diagnostics?.log?.close([...this.serverSessions]);
      } catch {
        // Uploaded next time, or by the button.
      }
      this.clientSessionId = '';
    }
    if (this.micNotice) this.clearMic();
    if (this.startTimer) clearTimeout(this.startTimer);
    this.startTimer = null;
    this.stopWatch?.();
    this.stopWatch = null;
    try {
      this.deps.audio.stop();
    } catch {
      // Not started.
    }
    this.deps.background.stop();
    void this.deps.keepAwake.deactivate();
    this.chunker = new PcmChunker();
    this.backlog.drain();
    const hub = this.hub;
    this.hub = null;
    this.connected = false;
    this.heard = 0;
    this.waitingStart = null;
    // A stop still waiting for the server's answer ends now.
    const waitingStop = this.waitingStop;
    this.waitingStop = null;
    waitingStop?.();
    await hub?.stop().catch(() => undefined);
  }
}

const blank = (value: string) => (value.trim() ? value.trim() : null);

/** SignalR's answer when the server has no such hub method (a backend from before the diagnostics). */
function missingMethod(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /method does not exist|unknown hub method/i.test(message);
}

/** A HubException's message, without SignalR's English prefix. */
function serverText(error: unknown): string | null {
  const message = error instanceof Error ? error.message : '';
  const match = /HubException:\s*(.+)$/.exec(message);
  return match?.[1]?.trim() || null;
}
