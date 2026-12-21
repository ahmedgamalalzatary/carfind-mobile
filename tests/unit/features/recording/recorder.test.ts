import { RECORDER_MESSAGES, RecordingController, type RecordingSetup } from '@/features/recording/recorder';
import { HALF_MINUTE_LEFT, ONE_MINUTE_LEFT } from '@/features/recording/rules';
import { useRecorderStore } from '@/features/recording/store';

import { recorderDeps } from '../../../utils/recording';

const setup: RecordingSetup = {
  info: { recorderName: 'خالد', district: 'السليمانية', street: 'التحلية', excelSheetName: '' },
  trackingMode: 'Auto',
  trackingIntervalSeconds: 2,
};

const run = (ms: number) => jest.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  jest.useFakeTimers();
  useRecorderStore.getState().reset();
});
afterEach(() => jest.useRealTimers());

async function started(d = recorderDeps(), s: RecordingSetup = setup) {
  const controller = new RecordingController(d);
  await controller.start(s);
  return { controller, d };
}

describe('RecordingController', () => {
  it('starts the microphone, the service, the screen lock and the GPS track', async () => {
    const { d } = await started();
    expect(d.recorder.prepare).toHaveBeenCalled();
    expect(d.recorder.record).toHaveBeenCalled();
    expect(d.background.start).toHaveBeenCalled();
    expect(d.keepAwake.activate).toHaveBeenCalled();
    expect(d.tracker.watch).toHaveBeenCalledWith(2000, expect.any(Function));
    expect(useRecorderStore.getState().status).toBe('recording');
  });

  it('refuses to start during a call, or without the microphone permission', async () => {
    const inCall = recorderDeps({ calls: { inCall: jest.fn(() => true) } });
    await expect(new RecordingController(inCall).start(setup)).rejects.toThrow(RECORDER_MESSAGES.inCall);
    expect(inCall.recorder.record).not.toHaveBeenCalled();

    const denied = recorderDeps({ permission: jest.fn(async () => false) });
    await expect(new RecordingController(denied).start(setup)).rejects.toThrow(RECORDER_MESSAGES.micPermission);
    expect(useRecorderStore.getState().status).toBe('idle');
  });

  it('says the microphone is busy when it cannot record, and undoes the start', async () => {
    const d = recorderDeps();
    d.recorder.record.mockImplementation(() => {
      throw new Error('in use');
    });
    await expect(new RecordingController(d).start(setup)).rejects.toThrow(RECORDER_MESSAGES.micBusy);
    expect(d.background.stop).toHaveBeenCalled();
    expect(d.keepAwake.deactivate).toHaveBeenCalled();
    expect(d.stopWatch).toHaveBeenCalled();
    expect(useRecorderStore.getState().status).toBe('idle');
  });

  it('keeps each GPS point with its place in the audio, skipping 0,0 and paused time', async () => {
    const { controller, d } = await started();
    await run(3000);
    d.gps({ accuracy: 40 });
    d.gps({ latitude: 0, longitude: 0 });
    controller.pause();
    await run(2500);
    d.gps();
    controller.resume();
    await run(2500);
    d.gps({ accuracy: 5 });
    await controller.stop();

    const draft = d.save.mock.calls[0]![0];
    expect(draft.points).toHaveLength(2);
    expect(draft.points[0]).toMatchObject({ latitude: 24.7, accuracyMeters: 40, isManual: false, audioOffsetMs: 3000 });
    expect(draft.points[1]).toMatchObject({ accuracyMeters: 5, audioOffsetMs: 5500 });
    expect(typeof draft.points[0]!.capturedAt).toBe('string');
  });

  it('shows a weak signal and the point count', async () => {
    const { d } = await started();
    await run(2000);
    d.gps({ accuracy: 60 });
    expect(useRecorderStore.getState()).toMatchObject({ points: 1, accuracy: 60 });
  });

  it('in manual mode drops a point only on a pin', async () => {
    const { controller, d } = await started(recorderDeps(), { ...setup, trackingMode: 'Manual' });
    expect(d.tracker.watch).not.toHaveBeenCalled();
    await run(1500);
    await controller.pin();
    await controller.stop();
    expect(d.save.mock.calls[0]![0].points).toEqual([expect.objectContaining({ isManual: true, audioOffsetMs: 1500 })]);
  });

  it('warns at 4:00, pulses in the last 30 seconds, and stops by itself at 5:00, keeping the file', async () => {
    const { d } = await started();
    await run(240_000);
    expect(d.alerts.gentle).toHaveBeenCalledTimes(1);
    expect(useRecorderStore.getState().notice).toMatchObject({ text: ONE_MINUTE_LEFT });
    await run(29_000);
    expect(d.alerts.countdownPulse).not.toHaveBeenCalled();
    await run(1_000);
    expect(d.alerts.countdownPulse.mock.calls).toEqual([['start']]);
    expect(useRecorderStore.getState().notice).toMatchObject({ text: HALF_MINUTE_LEFT });
    // Every other second, then each second, then harder in the last five.
    await run(14_000);
    expect(d.alerts.countdownPulse.mock.calls.slice(1)).toEqual(Array(7).fill(['slow']));
    await run(10_000);
    expect(d.alerts.countdownPulse.mock.calls.slice(8)).toEqual(Array(10).fill(['steady']));
    await run(7_000);
    expect(d.alerts.countdownPulse.mock.calls.slice(18)).toEqual([...Array(5).fill(['urgent']), ['end']]);
    expect(d.alerts.gentle).toHaveBeenCalledTimes(1);
    expect(d.recorder.stop).toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(
      expect.objectContaining({ uri: 'file:///cache/rec-1.m4a', durationMs: 300_000, trackingMode: 'Auto', trackingIntervalSeconds: 2 }),
    );
    expect(useRecorderStore.getState()).toMatchObject({ status: 'idle', savedId: 'p1', notice: { text: RECORDER_MESSAGES.maxReached } });
    expect(d.background.stop).toHaveBeenCalled();
  });

  it('pauses itself during a call and resumes after it', async () => {
    const inCall = jest.fn(() => false);
    const { d } = await started(recorderDeps({ calls: { inCall } }));
    inCall.mockReturnValue(true);
    await run(1000);
    expect(d.recorder.pause).toHaveBeenCalled();
    expect(useRecorderStore.getState()).toMatchObject({ status: 'paused', pausedByCall: true, notice: { text: RECORDER_MESSAGES.callPaused } });
    inCall.mockReturnValue(false);
    await run(1000);
    expect(d.recorder.record).toHaveBeenCalledTimes(2);
    expect(useRecorderStore.getState()).toMatchObject({ status: 'recording', pausedByCall: false });
  });

  it('keeps what was recorded when it cannot resume after a call', async () => {
    const inCall = jest.fn(() => false);
    const { d } = await started(recorderDeps({ calls: { inCall } }));
    inCall.mockReturnValue(true);
    await run(1000);
    d.recorder.record.mockImplementation(() => {
      throw new Error('busy');
    });
    inCall.mockReturnValue(false);
    await run(1000);
    expect(d.save).toHaveBeenCalled();
    expect(useRecorderStore.getState()).toMatchObject({ status: 'idle', notice: { text: RECORDER_MESSAGES.resumeFailed } });
  });

  it('a manual pause is not resumed by the call check', async () => {
    const { controller, d } = await started();
    controller.pause();
    await run(3000);
    expect(d.recorder.record).toHaveBeenCalledTimes(1);
    expect(useRecorderStore.getState().status).toBe('paused');
  });

  it('stops: releases everything and saves the recording for upload', async () => {
    const { controller, d } = await started();
    await run(5000);
    await controller.stop();
    expect(d.stopWatch).toHaveBeenCalled();
    expect(d.keepAwake.deactivate).toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(expect.objectContaining({ durationMs: 5000, info: setup.info }));
    expect(useRecorderStore.getState()).toMatchObject({ status: 'idle', savedId: 'p1', elapsedMs: 0 });
  });

  it('discards: releases everything, deletes the file and saves nothing', async () => {
    const { controller, d } = await started();
    await run(3000);
    controller.pause();
    await controller.discard();
    expect(d.drop).toHaveBeenCalledWith('file:///cache/rec-1.m4a');
    expect(d.save).not.toHaveBeenCalled();
    expect(d.stopWatch).toHaveBeenCalled();
    expect(d.background.stop).toHaveBeenCalled();
    expect(useRecorderStore.getState()).toMatchObject({ status: 'idle', elapsedMs: 0, savedId: null, notice: null });
  });

  it('a start the screen left (at the permission prompt) goes no further', async () => {
    let answer: (granted: boolean) => void = () => undefined;
    const d = recorderDeps({ permission: jest.fn(() => new Promise<boolean>((resolve) => (answer = resolve))) });
    const controller = new RecordingController(d);
    const starting = controller.start(setup);
    controller.dispose();
    answer(true);
    await starting;
    expect(d.tracker.watch).not.toHaveBeenCalled();
    expect(d.background.start).not.toHaveBeenCalled();
    expect(d.recorder.record).not.toHaveBeenCalled();
    expect(useRecorderStore.getState().status).toBe('idle');
  });

  it('tells the user when the recorder gave no file', async () => {
    const d = recorderDeps({ recorder: { ...recorderDeps().recorder, stop: jest.fn(async () => null) } });
    const { controller } = await started(d);
    await controller.stop();
    expect(d.save).not.toHaveBeenCalled();
    expect(useRecorderStore.getState().notice).toMatchObject({ text: RECORDER_MESSAGES.noFile });
  });
});
