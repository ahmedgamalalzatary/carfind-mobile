import { alerts } from '@/lib/alerts';
import { LIVE_MESSAGES, LiveSession, START_TIMEOUT_MS, STOP_TIMEOUT_MS, type LiveDeps } from '@/features/live/session';
import { useLiveStore } from '@/features/live/store';

import { fakeHub, liveDeps as deps } from '../../../utils/live';

jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn(), sessionEnded: jest.fn() } }));

const info = { recorderName: 'خالد', district: '', street: 'التحلية', excelSheetName: '' };
const plate = (id: number, isMatched = false) => ({
  id,
  normalizedPlate: 'ابج1234',
  vehicleType: null,
  isMatched,
  locationLink: null,
  checkedAt: '2026-12-05T09:00:00',
  bankName: isMatched ? 'الراجحي' : null,
  vehicleTypeInCheckFile: null,
});

const flush = () => jest.advanceTimersByTimeAsync(1);

beforeEach(() => {
  jest.useFakeTimers();
  useLiveStore.setState({ status: 'idle', session: null, plates: [], wanted: [], startedAt: null, lastPlateAt: null, notice: null });
});
afterEach(() => jest.useRealTimers());

async function started(server = fakeHub(), overrides: Partial<LiveDeps> = {}) {
  const d = deps(server, overrides);
  const session = new LiveSession(d);
  const starting = session.start(info);
  await flush();
  await starting;
  return { session, d, server };
}

describe('LiveSession', () => {
  it('starts on the server with the session info (blanks as null), then runs mic, GPS and the background service', async () => {
    const { d, server } = await started();
    // The phone's info rides along (diagnostics, 2026-12-31); session.diagnostics.test.ts covers it.
    expect(server.hub.invoke).toHaveBeenCalledWith('StartSessionWithClient', 'خالد', null, 'التحلية', null, expect.any(String));
    expect(useLiveStore.getState()).toMatchObject({ status: 'running', session: { id: 's1', displayName: 'جلسة 1' } });
    expect(d.audio.start).toHaveBeenCalled();
    expect(d.background.start).toHaveBeenCalled();
    expect(d.keepAwake.activate).toHaveBeenCalled();
    expect(d.location.watch).toHaveBeenCalled();
  });

  it('sends 200 ms chunks as base64 and the location', async () => {
    const { d, server } = await started();
    d.speak(3200 + 100);
    d.fix(24.7, 46.7);
    const chunks = server.hub.sent.filter(([m]) => m === 'SendAudioChunk');
    expect(chunks).toHaveLength(1);
    expect(typeof chunks[0]![1][0]).toBe('string');
    expect(Buffer.from(chunks[0]![1][0] as string, 'base64').byteLength).toBe(6400);
    expect(server.hub.sent).toContainEqual(['UpdateLocation', [24.7, 46.7]]);
  });

  it('gives up when the server does not answer the start within 15 seconds', async () => {
    const server = fakeHub({ answerStart: false });
    const session = new LiveSession(deps(server));
    const starting = session.start(info).catch((e: Error) => e);
    await jest.advanceTimersByTimeAsync(START_TIMEOUT_MS + 1);
    expect(await starting).toMatchObject({ message: LIVE_MESSAGES.startTimeout });
    expect(server.hub.stop).toHaveBeenCalled();
    expect(useLiveStore.getState().status).toBe('idle');
  });

  it("shows the server's start error", async () => {
    const server = fakeHub({ answerStart: false });
    const session = new LiveSession(deps(server));
    const starting = session.start(info).catch((e: Error) => e);
    await flush();
    server.emit('Error', { message: 'تعذّر بدء جلسة التشييك.' });
    expect(await starting).toMatchObject({ message: 'تعذّر بدء جلسة التشييك.' });
  });

  it('adds plates, updates corrections in place, and alarms for a wanted plate', async () => {
    const { server } = await started();
    server.emit('PlateChecked', plate(1));
    server.emit('PlateChecked', plate(2, true));
    server.emit('PlateChecked', { ...plate(1), normalizedPlate: 'ابد1234' });
    const plates = useLiveStore.getState().plates;
    expect(plates.map((p) => p.id)).toEqual([2, 1]);
    expect(plates[1]).toMatchObject({ normalizedPlate: 'ابد1234', edited: true });
    expect(alerts.wanted).toHaveBeenCalledTimes(1);
  });

  it('keeps with each plate its session and the place typed for it', async () => {
    const { server } = await started();
    server.emit('PlateChecked', plate(1));
    expect(useLiveStore.getState().plates[0]).toMatchObject({ sessionId: 's1', recorderName: 'خالد', street: 'التحلية', district: null });
  });

  it('lines wanted plates up to be shown, and takes back one the driver corrects', async () => {
    const { server } = await started();
    const waiting = () => useLiveStore.getState().wanted.map((p) => p.id);
    server.emit('PlateChecked', plate(1, true));
    server.emit('PlateChecked', plate(2, true));
    expect(waiting()).toEqual([1, 2]);
    server.emit('PlateChecked', plate(2));
    expect(waiting()).toEqual([1]);
    expect(alerts.stop).not.toHaveBeenCalled();
    server.emit('PlateChecked', plate(1));
    expect(waiting()).toEqual([]);
    expect(alerts.stop).toHaveBeenCalledTimes(1);
  });

  it('does not start while the phone is busy, and says why', async () => {
    const server = fakeHub();
    const session = new LiveSession(deps(server, { busy: () => 'مكالمة' }));
    await expect(session.start(info)).rejects.toThrow('مكالمة');
    expect(server.hub.start).not.toHaveBeenCalled();
    expect(useLiveStore.getState().status).toBe('idle');
  });

  it('hears how loud the microphone is, and nothing once it ends', async () => {
    const { session, d } = await started();
    d.speak(100, 32767);
    expect(session.level()).toBeCloseTo(1);
    const stopping = session.stop();
    await flush();
    await stopping;
    expect(session.level()).toBe(0);
  });

  it('stops: mic first, the last audio, then waits for the server before closing', async () => {
    const { session, d, server } = await started();
    d.speak(100);
    const stopping = session.stop();
    await flush();
    await stopping;
    expect(d.audio.stop).toHaveBeenCalled();
    expect(server.hub.sent.filter(([m]) => m === 'SendAudioChunk')).toHaveLength(1);
    expect(server.hub.invoke).toHaveBeenCalledWith('StopSession');
    expect(server.hub.stop).toHaveBeenCalled();
    expect(d.background.stop).toHaveBeenCalled();
    expect(d.stopWatch).toHaveBeenCalled();
    expect(useLiveStore.getState().status).toBe('idle');
  });

  it('holds audio while reconnecting, starts a new session, then sends what it held', async () => {
    const { d, server } = await started();
    server.dropConnection();
    expect(useLiveStore.getState()).toMatchObject({ status: 'reconnecting', notice: { text: LIVE_MESSAGES.reconnecting } });
    d.speak(3200 * 2);
    expect(server.hub.sent.filter(([m]) => m === 'SendAudioChunk')).toHaveLength(0);

    server.reconnect();
    await flush();
    expect(useLiveStore.getState()).toMatchObject({ status: 'running', session: { id: 's2' }, notice: { text: LIVE_MESSAGES.resumed } });
    expect(server.hub.sent.filter(([m]) => m === 'SendAudioChunk')).toHaveLength(2);
  });

  it('opens a new session on a fresh connection when the AI disconnects, with the audio held meanwhile', async () => {
    const first = fakeHub();
    const second = fakeHub();
    const hubs = [first, second];
    const { d } = await started(first, { createHub: () => hubs.shift()!.hub });
    first.emit('PlateChecked', plate(1));
    first.emit('AiDisconnected', { message: 'boom' });
    expect(useLiveStore.getState()).toMatchObject({ status: 'reconnecting', notice: { text: LIVE_MESSAGES.aiReopening } });
    d.speak(3200);
    // The connection left behind closes: not the end of the session.
    first.close();
    await flush();
    expect(first.hub.stop).toHaveBeenCalled();
    expect(useLiveStore.getState()).toMatchObject({ status: 'running', notice: { text: LIVE_MESSAGES.resumed } });
    expect(useLiveStore.getState().plates).toHaveLength(1);
    expect(second.hub.sent.filter(([m]) => m === 'SendAudioChunk')).toHaveLength(1);
    expect(d.audio.stop).not.toHaveBeenCalled();
    expect(alerts.sessionEnded).not.toHaveBeenCalled();
  });

  it('starts a new session when the server says it has none for this audio, keeping what is spoken meanwhile', async () => {
    const first = fakeHub();
    const second = fakeHub();
    const hubs = [first, second];
    const { d } = await started(first, { createHub: () => hubs.shift()!.hub });
    first.emit('PlateChecked', plate(1));
    first.emit('SessionNotActive', { message: 'انتهت جلسة التشييك.' });
    expect(useLiveStore.getState()).toMatchObject({ status: 'reconnecting', notice: { text: LIVE_MESSAGES.reopening } });
    d.speak(3200);
    await flush();
    expect(useLiveStore.getState()).toMatchObject({ status: 'running', notice: { text: LIVE_MESSAGES.resumed } });
    expect(useLiveStore.getState().plates).toHaveLength(1);
    expect(second.hub.sent.filter(([m]) => m === 'SendAudioChunk')).toHaveLength(1);
  });

  it('ends when the server loses the session again before any plate', async () => {
    const { server } = await started();
    server.emit('SessionNotActive', {});
    await flush();
    server.emit('SessionNotActive', {});
    await flush();
    expect(useLiveStore.getState()).toMatchObject({ status: 'idle', notice: { text: LIVE_MESSAGES.lost } });
    expect(alerts.sessionEnded).toHaveBeenCalledTimes(1);
  });

  it('ends when the AI cannot be reached again', async () => {
    const first = fakeHub();
    const second = fakeHub({ answerStart: false });
    const hubs = [first, second];
    await started(first, { createHub: () => hubs.shift()!.hub });
    first.emit('AiDisconnected', { message: 'boom' });
    await flush();
    second.emit('Error', { message: 'تعذّر بدء جلسة التشييك.' });
    await flush();
    expect(useLiveStore.getState()).toMatchObject({ status: 'idle', notice: { text: LIVE_MESSAGES.aiDisconnected } });
    expect(alerts.sessionEnded).toHaveBeenCalledTimes(1);
  });

  it('keeps the plates when the AI disconnects again without a plate between, and says a new session can start', async () => {
    const { server, d } = await started();
    server.emit('PlateChecked', plate(1));
    server.emit('AiDisconnected', { message: 'boom' });
    await flush();
    server.emit('AiDisconnected', { message: 'boom' });
    await flush();
    expect(useLiveStore.getState()).toMatchObject({ status: 'idle', notice: { text: LIVE_MESSAGES.aiDisconnected } });
    expect(useLiveStore.getState().plates).toHaveLength(1);
    expect(d.audio.stop).toHaveBeenCalled();
  });

  it('stops by itself after 10 minutes without a plate', async () => {
    await started();
    await jest.advanceTimersByTimeAsync(10 * 60 * 1000 + 16_000);
    expect(useLiveStore.getState()).toMatchObject({ status: 'idle', notice: { text: LIVE_MESSAGES.idleStopped } });
    expect(alerts.sessionEnded).toHaveBeenCalledTimes(1);
  });

  it('says the microphone is busy when it cannot start', async () => {
    const server = fakeHub();
    const d = deps(server, { audio: { start: jest.fn(async () => Promise.reject(new Error('busy'))), stop: jest.fn() } });
    const session = new LiveSession(d);
    const starting = session.start(info).catch((e: Error) => e);
    await jest.advanceTimersByTimeAsync(STOP_TIMEOUT_MS_PLUS);
    expect(await starting).toMatchObject({ message: LIVE_MESSAGES.micBusy });
    expect(useLiveStore.getState()).toMatchObject({ status: 'idle', notice: { text: LIVE_MESSAGES.micBusy } });
  });

  it('leaves nothing running when the session ends while the microphone is still starting', async () => {
    let micReady: () => void = () => undefined;
    const server = fakeHub();
    const d = deps(server, { audio: { start: jest.fn(() => new Promise<void>((resolve) => (micReady = resolve))), stop: jest.fn() } });
    const session = new LiveSession(d);
    const starting = session.start(info);
    await flush();
    const stopping = session.stop();
    await flush();
    await stopping;
    micReady();
    await starting;
    expect(useLiveStore.getState().status).toBe('idle');
    expect(d.background.start).not.toHaveBeenCalled();
    expect(d.location.watch).not.toHaveBeenCalled();
    expect(d.audio.stop).toHaveBeenCalledTimes(3);
  });

  it('ends at the timeout even when the server never answers the stop', async () => {
    const { session, server, d } = await started();
    const invoke = server.hub.invoke;
    server.hub.invoke = jest.fn((method: string, ...args: unknown[]) =>
      method === 'StopSession' ? new Promise<unknown>(() => undefined) : invoke(method, ...args),
    );
    const stopping = session.stop();
    await jest.advanceTimersByTimeAsync(STOP_TIMEOUT_MS + 1);
    await stopping;
    expect(server.hub.stop).toHaveBeenCalled();
    expect(d.background.stop).toHaveBeenCalled();
    expect(useLiveStore.getState().status).toBe('idle');
  });

  it('starts each new session on a clear screen', async () => {
    useLiveStore.setState({ plates: [{ ...plate(9) }] });
    await started();
    expect(useLiveStore.getState().plates).toEqual([]);
  });
});

const STOP_TIMEOUT_MS_PLUS = 16_000;
