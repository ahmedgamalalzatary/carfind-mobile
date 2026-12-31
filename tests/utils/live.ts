// A fake live-check hub and fake mic / GPS / background pieces, to play the server in tests.
import type { Hub, LiveDeps } from '@/features/live/session';

type Handler = (...args: never[]) => void;

/** A hub that records calls and lets the test play the server. */
export function fakeHub(opts: { answerStart?: boolean; answerStop?: boolean } = {}) {
  const handlers = new Map<string, Handler>();
  let reconnecting: (() => void) | null = null;
  let reconnected: (() => void) | null = null;
  let closed: (() => void) | null = null;
  const emit = (event: string, payload?: unknown) => (handlers.get(event) as ((p: unknown) => void) | undefined)?.(payload);
  let sessions = 0;
  const hub: Hub & { sent: [string, unknown[]][] } = {
    sent: [],
    start: jest.fn(async () => undefined),
    stop: jest.fn(async () => undefined),
    invoke: jest.fn(async (method: string) => {
      if ((method === 'StartSession' || method === 'StartSessionWithClient') && opts.answerStart !== false) {
        sessions += 1;
        setTimeout(() => emit('SessionStarted', { sessionId: `s${sessions}`, displayName: `جلسة ${sessions}` }), 0);
      }
      if (method === 'StopSession' && opts.answerStop !== false) setTimeout(() => emit('SessionStopped', {}), 0);
      return undefined;
    }),
    send: jest.fn(async (method: string, ...args: unknown[]) => {
      hub.sent.push([method, args]);
    }),
    on: jest.fn((event: string, handler: Handler) => void handlers.set(event, handler)),
    onreconnecting: jest.fn((h: () => void) => void (reconnecting = h)),
    onreconnected: jest.fn((h: () => void) => void (reconnected = h)),
    onclose: jest.fn((h: () => void) => void (closed = h)),
  };
  return {
    hub,
    emit,
    dropConnection: () => reconnecting?.(),
    reconnect: () => reconnected?.(),
    close: () => closed?.(),
  };
}

export function liveDeps(server: ReturnType<typeof fakeHub>, overrides: Partial<LiveDeps> = {}) {
  let onBuffer: ((data: ArrayBuffer, rate: number, channels: number) => void) | null = null;
  const stopWatch = jest.fn();
  const d: LiveDeps & { speak: (samples: number, value?: number) => void; stopWatch: jest.Mock; fix: (lat: number, lng: number) => void } = {
    createHub: () => server.hub,
    audio: {
      start: jest.fn(async (cb) => void (onBuffer = cb)),
      stop: jest.fn(),
    },
    location: {
      watch: jest.fn(async (cb) => {
        d.fix = cb;
        return stopWatch;
      }),
    },
    background: { start: jest.fn(), stop: jest.fn() },
    keepAwake: { activate: jest.fn(), deactivate: jest.fn() },
    speak: (samples, value = 0) => onBuffer?.(new Int16Array(samples).fill(value).buffer, 16000, 1),
    stopWatch,
    fix: () => undefined,
    ...overrides,
  };
  return d;
}

