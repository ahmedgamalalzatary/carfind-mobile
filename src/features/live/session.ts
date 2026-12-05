// One live-check session over the hub `/hubs/live-check` (backend LiveCheckHub):
//   StartSession → SendAudioChunk* + UpdateLocation* → StopSession
//   SessionStarted, PlateChecked, SessionStopped, AiDisconnected {message}, Error {message}
// The server finalizes a session when the connection drops, so after a reconnect a new session is
// started and the audio held meanwhile is sent to it.
import type { PlateResult } from '@/features/checks/rules';
import { alerts } from '@/lib/alerts';

import { PcmChunker, toBase64, toMono16k } from './pcm';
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
  now?: () => number;
};

export const START_TIMEOUT_MS = 15_000;
/** The server waits up to 10 s for the AI's last plates before it answers a stop. */
export const STOP_TIMEOUT_MS = 15_000;
const IDLE_CHECK_MS = 15_000;

export const LIVE_MESSAGES = {
  startTimeout: 'تأخر بدء الجلسة أكثر من 15 ثانية. تأكد من الاتصال وحاول مرة أخرى.',
  startFailed: 'تعذّر بدء جلسة التشييك. حاول مرة أخرى.',
  micBusy: 'تعذّر تشغيل الميكروفون. ربما هو مشغول بمكالمة أو تطبيق آخر.',
  reconnecting: 'انقطع الاتصال. نحاول إعادة الاتصال، والصوت محفوظ مؤقتاً.',
  resumed: 'عاد الاتصال وبدأت جلسة جديدة. الجلسة السابقة محفوظة في السجل.',
  lost: 'تعذّر إعادة الاتصال بالخادم، فتوقفت الجلسة. اللوحات التي وصلت محفوظة.',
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
  private readonly now: () => number;

  constructor(private readonly deps: LiveDeps) {
    this.now = deps.now ?? Date.now;
  }

  private get store() {
    return useLiveStore.getState();
  }

  /** Connects and starts a session. Rejects with an Arabic message when it cannot. */
  async start(info: SessionInfo): Promise<void> {
    if (this.hub) return;
    this.info = info;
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
      this.store.sessionStarted({ id: started.sessionId, displayName: started.displayName }, this.now());
    } catch (error) {
      await this.teardown();
      this.store.ended();
      throw error instanceof Error ? error : new Error(LIVE_MESSAGES.startFailed);
    }

    try {
      await this.deps.audio.start((data, rate, channels) => this.onAudio(data, rate, channels));
    } catch (error) {
      // The audio source words its own refusals (e.g. no permission); anything else means busy.
      const text = error instanceof Error && /[؀-ۿ]/.test(error.message) ? error.message : LIVE_MESSAGES.micBusy;
      await this.stop();
      this.store.setNotice({ tone: 'danger', text });
      throw new Error(text);
    }
    this.deps.background.start();
    void this.deps.keepAwake.activate();
    this.stopWatch = await this.deps.location
      .watch((lat, lng) => {
        if (this.connected) void this.hub?.send('UpdateLocation', lat, lng).catch(() => undefined);
      })
      .catch(() => null);
    this.idleTimer = setInterval(() => this.checkIdle(), IDLE_CHECK_MS);
  }

  /** "إنهاء": stops the microphone, waits for the last plates, then closes. */
  async stop(): Promise<void> {
    const hub = this.hub;
    if (!hub) return;
    this.store.setStatus('stopping');
    this.deps.audio.stop();
    const last = this.chunker.flush();
    if (last && this.connected) await hub.send('SendAudioChunk', toBase64(last)).catch(() => undefined);
    if (this.connected) {
      const stopped = new Promise<void>((resolve) => {
        this.waitingStop = resolve;
        setTimeout(resolve, STOP_TIMEOUT_MS);
      });
      await hub.invoke('StopSession').catch(() => undefined);
      await stopped;
    }
    await this.teardown();
    this.store.ended();
  }

  private startOnServer(hub: Hub): Promise<Started> {
    const info = this.info!;
    return new Promise<Started>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waitingStart = null;
        reject(new Error(LIVE_MESSAGES.startTimeout));
      }, START_TIMEOUT_MS);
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
      hub
        .invoke('StartSession', blank(info.recorderName), blank(info.district), blank(info.street), blank(info.excelSheetName))
        .catch((error: unknown) => this.waitingStart?.reject(new Error(serverText(error) ?? LIVE_MESSAGES.startFailed)));
    });
  }

  private listen(hub: Hub) {
    hub.on('SessionStarted', ((payload: { sessionId: string; displayName: string }) => {
      const waiting = this.waitingStart;
      this.waitingStart = null;
      waiting?.resolve({ sessionId: payload.sessionId, displayName: payload.displayName });
    }) as (...args: never[]) => void);

    hub.on('PlateChecked', ((plate: PlateResult) => {
      this.store.plateChecked(plate, this.now());
      if (plate.isMatched) void alerts.wanted();
    }) as (...args: never[]) => void);

    hub.on('SessionStopped', (() => {
      this.waitingStop?.();
      this.waitingStop = null;
    }) as (...args: never[]) => void);

    hub.on('AiDisconnected', (() => {
      this.store.setNotice({ tone: 'danger', text: LIVE_MESSAGES.aiDisconnected });
      void this.teardown().then(() => this.store.ended());
    }) as (...args: never[]) => void);

    hub.on('Error', ((payload?: { message?: string }) => {
      const text = payload?.message || LIVE_MESSAGES.startFailed;
      if (this.waitingStart) {
        const waiting = this.waitingStart;
        this.waitingStart = null;
        waiting.reject(new Error(text));
      } else {
        this.store.setNotice({ tone: 'danger', text });
      }
    }) as (...args: never[]) => void);

    hub.onreconnecting(() => {
      this.connected = false;
      if (this.store.status === 'running') {
        this.store.setStatus('reconnecting');
        this.store.setNotice({ tone: 'warning', text: LIVE_MESSAGES.reconnecting });
      }
    });

    hub.onreconnected(() => {
      this.connected = true;
      if (this.store.status !== 'reconnecting') return;
      // The server finalized the old session when the connection dropped: start a new one.
      this.startOnServer(hub).then(
        (started) => {
          this.store.sessionStarted({ id: started.sessionId, displayName: started.displayName }, this.now());
          this.store.setNotice({ tone: 'info', text: LIVE_MESSAGES.resumed });
          for (const chunk of this.backlog.drain()) void hub.send('SendAudioChunk', toBase64(chunk)).catch(() => undefined);
        },
        () => this.lose(),
      );
    });

    hub.onclose(() => {
      this.connected = false;
      if (this.store.status === 'running' || this.store.status === 'reconnecting') this.lose();
    });
  }

  private lose() {
    this.store.setNotice({ tone: 'danger', text: LIVE_MESSAGES.lost });
    void this.teardown().then(() => this.store.ended());
  }

  private onAudio(data: ArrayBuffer, sampleRate: number, channels: number) {
    const samples = toMono16k(new Int16Array(data), sampleRate, channels);
    for (const chunk of this.chunker.push(samples)) {
      if (this.connected && this.store.status === 'running') {
        void this.hub?.send('SendAudioChunk', toBase64(chunk)).catch(() => this.backlog.push(chunk));
      } else {
        this.backlog.push(chunk);
      }
    }
  }

  private checkIdle() {
    const { startedAt, lastPlateAt, status } = this.store;
    if (status !== 'running' || startedAt === null) return;
    if (idleRemainingMs({ startedAt, lastPlateAt }, this.now()) === 0) {
      void this.stop().then(() => this.store.setNotice({ tone: 'warning', text: LIVE_MESSAGES.idleStopped }));
    }
  }

  private async teardown() {
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = null;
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
    this.waitingStart = null;
    this.waitingStop = null;
    await hub?.stop().catch(() => undefined);
  }
}

const blank = (value: string) => (value.trim() ? value.trim() : null);

/** A HubException's message, without SignalR's English prefix. */
function serverText(error: unknown): string | null {
  const message = error instanceof Error ? error.message : '';
  const match = /HubException:\s*(.+)$/.exec(message);
  return match?.[1]?.trim() || null;
}
