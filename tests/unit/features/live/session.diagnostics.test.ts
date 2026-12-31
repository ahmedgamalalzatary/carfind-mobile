import { MIC_TEXTS, type NativeSnapshot } from '@/features/live/diagnostics';
import { HEARTBEAT_MS, LIVE_MESSAGES, LiveSession, RECORDER_STALL_MS, type LiveDeps } from '@/features/live/session';
import { useLiveStore } from '@/features/live/store';

import { fakeHub, liveDeps as deps } from '../../../utils/live';

jest.mock('@/lib/alerts', () => ({
  alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn(), sessionEnded: jest.fn(), micLost: jest.fn() },
}));

const info = { recorderName: 'خالد', district: '', street: 'التحلية', excelSheetName: '' };
const plate = { id: 7, normalizedPlate: 'حيع6681', vehicleType: null, isMatched: false, locationLink: null, checkedAt: '2026-12-31T19:00:00', bankName: null, vehicleTypeInCheckFile: null };
const flush = () => jest.advanceTimersByTimeAsync(1);

const snapshot = (over: Partial<NativeSnapshot> = {}): NativeSnapshot => ({
  silenced: false,
  recorders: 1,
  source: 'VOICE_RECOGNITION',
  device: 'builtin_mic',
  mode: 'NORMAL',
  saver: false,
  idle: false,
  thermal: 0,
  batteryExempt: false,
  bucket: 'active',
  battery: 80,
  charging: false,
  screenOn: true,
  serviceAlive: true,
  ...over,
});

function diagnostics(state: { snap: NativeSnapshot | null }) {
  const log = { open: jest.fn(), write: jest.fn(), close: jest.fn() };
  return {
    log,
    deps: {
      snapshot: () => state.snap,
      client: () => ({ app: 'carfind-rn', build: '6711fbf', device: 'Xiaomi M2012K11AG', android: '13' }),
      appState: () => 'background',
      network: () => 'wifi',
      log,
    },
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  useLiveStore.setState({ status: 'idle', session: null, plates: [], wanted: [], startedAt: null, lastPlateAt: null, notice: null });
});
afterEach(() => jest.useRealTimers());

async function started(state = { snap: snapshot() as NativeSnapshot | null }, server = fakeHub(), overrides: Partial<LiveDeps> = {}) {
  const diag = diagnostics(state);
  const d = deps(server, { diagnostics: diag.deps, ...overrides });
  const session = new LiveSession(d);
  const starting = session.start(info);
  await flush();
  await starting;
  return { session, d, server, diag, state };
}

const reports = (server: ReturnType<typeof fakeHub>, kind: string) =>
  server.hub.sent.filter(([m, args]) => m === 'ReportEvent' && args[0] === kind).map(([, args]) => JSON.parse(args[1] as string));
const beats = (server: ReturnType<typeof fakeHub>) =>
  server.hub.sent.filter(([m]) => m === 'ReportHealth').map(([, args]) => JSON.parse(args[0] as string));

describe('LiveSession diagnostics', () => {
  it('starts with the phone and app info, so the server can tie the session to this phone', async () => {
    const { server, diag } = await started();
    const call = (server.hub.invoke as jest.Mock).mock.calls.find(([m]) => m === 'StartSessionWithClient');
    expect(call?.slice(1, 5)).toEqual(['خالد', null, 'التحلية', null]);
    const client = JSON.parse(call![5] as string);
    expect(client).toMatchObject({ app: 'carfind-rn', build: '6711fbf', device: 'Xiaomi M2012K11AG', android: '13' });
    expect(client.clientSessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(diag.log.open).toHaveBeenCalledWith(client.clientSessionId);
  });

  it('falls back to the old StartSession when the server does not know the new method', async () => {
    const server = fakeHub();
    const invoke = server.hub.invoke as jest.Mock;
    const original = invoke.getMockImplementation()!;
    invoke.mockImplementation(async (method: string, ...args: unknown[]) => {
      if (method === 'StartSessionWithClient') throw new Error("Failed to invoke 'StartSessionWithClient' due to an error on the server. HubException: Method does not exist.");
      return original(method, ...args);
    });
    await started(undefined, server);
    expect(invoke).toHaveBeenCalledWith('StartSession', 'خالد', null, 'التحلية', null);
    expect(useLiveStore.getState().status).toBe('running');
  });

  it('sends a heartbeat every 5 seconds with the mic, app, power, network and audio counters', async () => {
    const { server, d } = await started();
    for (let i = 0; i < 5; i++) {
      d.speak(3200, 900);
      await jest.advanceTimersByTimeAsync(HEARTBEAT_MS / 5);
    }
    const [beat] = beats(server);
    expect(beat).toMatchObject({
      v: 1,
      seq: 1,
      sessionId: 's1',
      rec: { buffers: 5, restarts: 0 },
      send: { sent: 5, backlog: 0, dropped: 0, hub: 'connected', reconnects: 0 },
      mic: { silenced: false, mode: 'NORMAL', device: 'builtin_mic', source: 'VOICE_RECOGNITION', recorders: 1 },
      app: { state: 'background', screen: true, serviceAlive: true },
      power: { saver: false, idle: false, bucket: 'active', battery: 80 },
      net: { type: 'wifi' },
    });
    expect(beat.audio5s.zeroPct).toBe(0);
    expect(beat.clientSessionId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('warns when Android silences the mic (a call or another app) and clears it when the mic is back', async () => {
    const { server, state } = await started();
    state.snap = snapshot({ silenced: true });
    await jest.advanceTimersByTimeAsync(1000);
    expect(reports(server, 'mic_silenced')).toHaveLength(1);
    expect(useLiveStore.getState().notice).toEqual({ tone: 'warning', text: MIC_TEXTS.taken });
    state.snap = snapshot();
    await jest.advanceTimersByTimeAsync(1000);
    expect(reports(server, 'mic_unsilenced')).toHaveLength(1);
    expect(useLiveStore.getState().notice).toBeNull();
  });

  it('warns after 3 s of exact-zero audio even when the phone does not say why', async () => {
    const { server, d } = await started();
    d.speak(16000 * 3.2, 0);
    expect(useLiveStore.getState().notice).toEqual({ tone: 'warning', text: MIC_TEXTS.dead });
    d.speak(1600, 500);
    expect(useLiveStore.getState().notice).toBeNull();
    await flush();
    expect(reports(server, 'zero_audio_start')).toHaveLength(1);
    expect(reports(server, 'zero_audio_end')).toHaveLength(1);
  });

  it("shows the server's mic warning, worded by what the phone sees, and clears it when the AI hears sound again", async () => {
    const { server } = await started();
    server.emit('LiveWarning', { code: 'audio_zero', message: MIC_TEXTS.taken, source: 'ai', sinceMs: 1000, seconds: 3 });
    // Not silenced and no call on the phone: the mic itself hears nothing.
    expect(useLiveStore.getState().notice).toEqual({ tone: 'warning', text: MIC_TEXTS.dead });
    server.emit('LiveWarning', { code: 'audio_back', message: null, source: 'ai', sinceMs: 1000, seconds: 9 });
    expect(useLiveStore.getState().notice).toBeNull();
  });

  it("uses the server's words when the phone cannot tell (no native snapshot)", async () => {
    const { server } = await started({ snap: null });
    server.emit('LiveWarning', { code: 'audio_zero', message: MIC_TEXTS.taken, source: 'ai' });
    expect(useLiveStore.getState().notice).toEqual({ tone: 'warning', text: MIC_TEXTS.taken });
  });

  it('never clears a notice that is not its own', async () => {
    const { server } = await started();
    useLiveStore.getState().setNotice({ tone: 'info', text: LIVE_MESSAGES.resumed });
    server.emit('LiveWarning', { code: 'audio_back', message: null, source: 'ai' });
    expect(useLiveStore.getState().notice).toEqual({ tone: 'info', text: LIVE_MESSAGES.resumed });
  });

  it('restarts a recorder that stopped giving audio, up to 3 times, then says it failed', async () => {
    const { server, d } = await started();
    d.speak(3200, 300);
    const start = d.audio.start as jest.Mock;
    expect(start).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(RECORDER_STALL_MS + 1000);
    expect(start).toHaveBeenCalledTimes(2);
    expect(reports(server, 'recorder_restart')).toHaveLength(1);
    expect(useLiveStore.getState().notice).toEqual({ tone: 'warning', text: MIC_TEXTS.restarting });
    d.speak(3200, 300);
    expect(useLiveStore.getState().notice).toBeNull();
    start.mockImplementation(async () => {
      throw new Error('busy');
    });
    await jest.advanceTimersByTimeAsync((RECORDER_STALL_MS + 1000) * 3);
    expect(start).toHaveBeenCalledTimes(4);
    expect(reports(server, 'recorder_failed')).toHaveLength(1);
    expect(useLiveStore.getState().notice).toEqual({ tone: 'danger', text: LIVE_MESSAGES.micBusy });
  });

  it('confirms each plate it shows', async () => {
    const { server } = await started();
    server.emit('PlateChecked', plate);
    await flush();
    expect(reports(server, 'plate_received')).toEqual([expect.objectContaining({ id: 7, plate: 'حيع6681', matched: false })]);
  });

  it('logs everything to the phone log and hands it over for upload with every server session', async () => {
    const { session, server, diag } = await started();
    server.emit('PlateChecked', plate);
    server.emit('LiveWarning', { code: 'audio_zero', source: 'ai' });
    server.dropConnection();
    server.reconnect();
    await flush();
    const stopping = session.stop();
    await flush();
    await stopping;
    const kinds = diag.log.write.mock.calls.map(([k]) => k);
    expect(kinds).toEqual(expect.arrayContaining(['client_info', 'session_started', 'plate_received', 'live_warning', 'hub_state', 'session_stopped']));
    expect(diag.log.close).toHaveBeenCalledWith(['s1', 's2']);
  });

  it('keeps events made while disconnected and sends them when the connection is back', async () => {
    const { server, state } = await started();
    server.dropConnection();
    state.snap = snapshot({ saver: true });
    await jest.advanceTimersByTimeAsync(1000);
    expect(reports(server, 'power_saver')).toHaveLength(0);
    server.reconnect();
    await flush();
    expect(reports(server, 'power_saver')).toHaveLength(1);
  });
});
