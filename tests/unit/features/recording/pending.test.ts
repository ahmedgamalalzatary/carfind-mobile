import { api } from '@/api';
import {
  discardPending,
  RecordingUploads,
  savePending,
  usePendingRecordings,
  type UploadEvent,
} from '@/features/recording/pending';
import type { RecordingDraft } from '@/features/recording/recorder';
import { deleteRecordingFile, keepRecordingFile } from '@/features/recording/storage';

import { fail, ok, routeFetch, transfers, uploadReply } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';

jest.mock('@/features/recording/storage', () => ({
  keepRecordingFile: jest.fn(async (_uri: string, id: string) => `file:///docs/recordings/${id}.m4a`),
  deleteRecordingFile: jest.fn(),
}));

const point = (n: number) => ({
  latitude: 24.7,
  longitude: 46.7,
  capturedAt: '2026-12-05T08:00:00.000Z',
  accuracyMeters: 5,
  isManual: false,
  audioOffsetMs: n * 2000,
});

const draft = (overrides: Partial<RecordingDraft> = {}): RecordingDraft => ({
  info: { recorderName: 'خالد', district: 'السليمانية', street: 'التحلية', excelSheetName: '' },
  trackingMode: 'Auto',
  trackingIntervalSeconds: 2,
  uri: 'file:///cache/rec.m4a',
  durationMs: 60_000,
  points: [point(1), point(2)],
  recordedAt: 1,
  ...overrides,
});

const matchedRow = {
  id: 9,
  normalizedPlate: 'سصع99',
  notes: null,
  vehicleType: null,
  street: 'التحلية',
  district: 'السليمانية',
  recordedAt: '2026-12-05T08:00:30',
  locationLink: null,
  recorderName: 'خالد',
  isMatched: true,
  bankName: 'الراجحي',
  vehicleTypeInCheckFile: 'كامري',
};

function uploads() {
  const u = new RecordingUploads({ client: api, deleteFile: deleteRecordingFile, pollEveryMs: 1000, pollForMs: 10_000 });
  const events: UploadEvent[] = [];
  u.subscribe((e) => events.push(e));
  return { u, events };
}

const items = () => usePendingRecordings.getState().items;

beforeEach(async () => {
  jest.useFakeTimers();
  await signedInAs('User');
  usePendingRecordings.setState({ items: [] });
});
afterEach(() => jest.useRealTimers());

describe('pending recordings', () => {
  it('keeps a finished recording in the app folder, waiting', async () => {
    const id = await savePending(draft(), 'p1');
    expect(id).toBe('p1');
    expect(keepRecordingFile).toHaveBeenCalledWith('file:///cache/rec.m4a', 'p1');
    expect(items()[0]).toMatchObject({ id: 'p1', fileUri: 'file:///docs/recordings/p1.m4a', state: 'waiting', serverId: null });
  });

  it('"حذف" removes it and its file', async () => {
    await savePending(draft(), 'p1');
    expect(discardPending('p1')).toBe(true);
    expect(items()).toEqual([]);
    expect(deleteRecordingFile).toHaveBeenCalledWith('file:///docs/recordings/p1.m4a');
  });
});

describe('RecordingUploads', () => {
  it('creates the session, sends the points, uploads the audio, then reports the plates and the wanted ones', async () => {
    let polls = 0;
    const fetchMock = routeFetch({
      'POST /recording-sessions': () => ok({ id: 'srv1', displayName: 'التحلية', status: 'Recording' }),
      'POST /recording-sessions/srv1/gps-points': () => ok(true),
      'GET /recording-sessions/srv1/status': () =>
        ok({ id: 'srv1', status: ++polls < 2 ? 'Processing' : 'Completed', totalPlates: 7, matchedCount: 1, processingError: null }),
      'GET /recording-sessions/srv1/matched': () => ok({ items: [matchedRow], pageNumber: 1, pageSize: 50, totalCount: 1, totalPages: 1 }),
    });
    transfers().upload.mockResolvedValue(uploadReply(202, true));
    await savePending(draft(), 'p1');
    const { u, events } = uploads();

    u.enqueue('p1');
    expect(items()[0]!.state).toBe('uploading');
    await jest.advanceTimersByTimeAsync(2500);

    const create = fetchMock.mock.calls.find(([url, init]) => url.endsWith('/recording-sessions') && init.method === 'POST')!;
    expect(JSON.parse(create[1].body as string)).toEqual({
      recorderName: 'خالد',
      district: 'السليمانية',
      street: 'التحلية',
      excelSheetName: 'ManualCheck',
      trackingMode: 'Auto',
      trackingIntervalSeconds: 2,
    });
    const points = fetchMock.mock.calls.find(([url]) => url.includes('/gps-points'))!;
    expect(JSON.parse(points[1].body as string).points).toHaveLength(2);
    expect(transfers().upload).toHaveBeenCalledWith(
      expect.objectContaining({ fileUri: 'file:///docs/recordings/p1.m4a', fieldName: 'audio', mimeType: 'audio/mp4' }),
    );
    expect(items()).toEqual([]);
    expect(deleteRecordingFile).toHaveBeenCalledWith('file:///docs/recordings/p1.m4a');
    expect(events).toEqual([{ kind: 'done', serverId: 'srv1', displayName: 'التحلية', plates: 7, matched: [matchedRow] }]);
  });

  it('keeps a failed upload on the phone and continues where it stopped', async () => {
    let created = 0;
    routeFetch({
      'POST /recording-sessions': () => {
        created += 1;
        return ok({ id: 'srv1', displayName: 'التحلية', status: 'Recording' });
      },
      'POST /recording-sessions/srv1/gps-points': () => ok(true),
      'GET /recording-sessions/srv1/status': () =>
        ok({ id: 'srv1', status: 'Completed', totalPlates: 0, matchedCount: 0, processingError: null }),
    });
    transfers().upload.mockRejectedValueOnce(new TypeError('Network request failed'));
    await savePending(draft(), 'p1');
    const { u, events } = uploads();

    u.enqueue('p1');
    await jest.advanceTimersByTimeAsync(10);
    expect(items()[0]).toMatchObject({ state: 'failed', serverId: 'srv1', pointsSent: 2 });
    expect(events[0]).toMatchObject({ kind: 'uploadFailed', id: 'p1' });

    transfers().upload.mockResolvedValue(uploadReply(202, true));
    u.enqueueAll();
    await jest.advanceTimersByTimeAsync(1500);
    expect(created).toBe(1);
    expect(items()).toEqual([]);
    expect(events.at(-1)).toMatchObject({ kind: 'done', plates: 0, matched: [] });
  });

  it('starts over when the server session was deleted meanwhile', async () => {
    routeFetch({
      'POST /recording-sessions/old/gps-points': () => fail(404, 'التسجيل غير موجود.'),
    });
    await savePending(draft(), 'p1');
    usePendingRecordings.getState().patch('p1', { serverId: 'old', displayName: 'التحلية' });
    const { u } = uploads();
    u.enqueue('p1');
    await jest.advanceTimersByTimeAsync(10);
    expect(items()[0]).toMatchObject({ state: 'failed', serverId: null, pointsSent: 0 });
  });

  it('reports a failed transcription, and one that takes too long', async () => {
    routeFetch({
      'GET /recording-sessions/a/status': () => ok({ id: 'a', status: 'Failed', totalPlates: 0, matchedCount: 0, processingError: 'AI down' }),
      'GET /recording-sessions/b/status': () => ok({ id: 'b', status: 'Processing', totalPlates: 0, matchedCount: 0, processingError: null }),
    });
    const { u, events } = uploads();
    void u.watch('a', 'أ');
    void u.watch('b', 'ب');
    await jest.advanceTimersByTimeAsync(11_000);
    expect(events).toEqual([
      { kind: 'failed', serverId: 'a', displayName: 'أ', error: 'AI down' },
      { kind: 'slow', serverId: 'b', displayName: 'ب' },
    ]);
  });

  it('uploads one at a time', async () => {
    let releaseFirst: () => void = () => undefined;
    routeFetch({
      'POST /recording-sessions': () => ok({ id: 'srv', displayName: 'التحلية', status: 'Recording' }),
      'POST /recording-sessions/srv/gps-points': () => ok(true),
      'GET /recording-sessions/srv/status': () => ok({ id: 'srv', status: 'Processing', totalPlates: 0, matchedCount: 0, processingError: null }),
    });
    transfers().upload.mockImplementationOnce(
      () => new Promise((resolve) => (releaseFirst = () => resolve(uploadReply(202, true)))),
    );
    transfers().upload.mockResolvedValue(uploadReply(202, true));
    await savePending(draft(), 'p1');
    await savePending(draft({ points: [] }), 'p2');
    const { u } = uploads();
    u.enqueueAll();
    await jest.advanceTimersByTimeAsync(10);
    expect(transfers().upload).toHaveBeenCalledTimes(1);
    releaseFirst();
    await jest.advanceTimersByTimeAsync(10);
    expect(transfers().upload).toHaveBeenCalledTimes(2);
    expect(items()).toEqual([]);
  });
});
