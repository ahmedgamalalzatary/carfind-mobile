import { MemberLocationResponder, type LocationHub } from '@/features/team/responder';
import {
  cooldownSeconds,
  coordinatesText,
  filterDataFiles,
  filterBySource,
  memberProblem,
  platesTerm,
  sourceCounts,
  type MatchedPlateRow,
} from '@/features/team/rules';

const row = (source: 'Archive' | 'LiveCheck', id: number): MatchedPlateRow => ({
  source,
  id,
  userId: 'u1',
  userFullName: 'سارة',
  recorderName: null,
  normalizedPlate: 'ابج1234',
  rawPlate: 'ا ب ج 1234',
  vehicleType: null,
  district: null,
  street: null,
  notes: null,
  locationLink: null,
  recordedAt: '2026-12-05T10:00:00Z',
  sessionId: null,
  appendedToDataFileId: null,
});

describe('team rules', () => {
  it('checks a member edit like the server', () => {
    expect(memberProblem({ fullName: ' ', email: 'a@b.co' })).toBe('الاسم مطلوب.');
    expect(memberProblem({ fullName: 'x'.repeat(151), email: 'a@b.co' })).toBe('الاسم لا يزيد عن 150 حرفاً.');
    expect(memberProblem({ fullName: 'سارة', email: 'not-an-email' })).toBe('البريد الإلكتروني غير صالح.');
    expect(memberProblem({ fullName: 'سارة', email: ' sara@x.com ' })).toBeNull();
  });

  it('splits matched plates by source with counts', () => {
    const rows = [row('Archive', 1), row('LiveCheck', 1), row('LiveCheck', 2)];
    expect(sourceCounts(rows)).toEqual({ all: 3, LiveCheck: 2, Archive: 1 });
    expect(filterBySource(rows, 'Archive')).toHaveLength(1);
    expect(filterBySource(rows, 'all')).toHaveLength(3);
  });

  it('sends a plate typed as it is shown the way the server keeps it, and leaves names alone', () => {
    expect(platesTerm(' ا ب ج 1234 ')).toBe('ابج1234');
    expect(platesTerm('أ ب ١٢')).toBe('اب12');
    expect(platesTerm('1234')).toBe('1234');
    expect(platesTerm('سارة أحمد')).toBe('سارة أحمد');
    expect(platesTerm('  ')).toBe('');
  });

  it('searches data files and reads the cooldown', () => {
    const files = [{ id: '1', fileName: 'الملز.xlsx' }, { id: '2', fileName: 'العليا.xlsx' }];
    expect(filterDataFiles(files, ' الملز ').map((f) => f.id)).toEqual(['1']);
    expect(filterDataFiles(files, '')).toHaveLength(2);
    expect(cooldownSeconds('استنى 4 ثواني قبل ما تطلب تاني.')).toBe(4);
    expect(cooldownSeconds('خطأ')).toBeNull();
    expect(coordinatesText({ latitude: 24.7136, longitude: 46.6753 })).toBe('24.713600, 46.675300');
  });
});

class FakeHub implements LocationHub {
  handlers = new Map<string, (...args: never[]) => void>();
  closed: ((error?: Error) => void) | null = null;
  start = jest.fn(async () => undefined);
  stop = jest.fn(async () => undefined);
  invoke = jest.fn(async (_method: string, ..._args: unknown[]) => undefined as unknown);
  on(event: string, handler: (...args: never[]) => void) {
    this.handlers.set(event, handler);
  }
  onclose(handler: (error?: Error) => void) {
    this.closed = handler;
  }
  request(id: string) {
    (this.handlers.get('LocationRequested') as unknown as (id: string) => void)(id);
  }
}

describe('MemberLocationResponder', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('answers a request with one reading, or unavailable when it has none', async () => {
    const hub = new FakeHub();
    const locate = jest.fn().mockResolvedValueOnce({ latitude: 24.7, longitude: 46.6 }).mockResolvedValueOnce(null);
    const responder = new MemberLocationResponder({ createHub: () => hub, locate });
    await responder.start();
    expect(hub.start).toHaveBeenCalled();

    hub.request('r1');
    await jest.runAllTimersAsync();
    expect(hub.invoke).toHaveBeenCalledWith('ReportLocation', 'r1', 24.7, 46.6);

    hub.request('r2');
    await jest.runAllTimersAsync();
    expect(hub.invoke).toHaveBeenCalledWith('ReportUnavailable', 'r2');
    await responder.stop();
    expect(hub.stop).toHaveBeenCalled();
  });

  it('answers unavailable when reading the location fails', async () => {
    const hub = new FakeHub();
    const responder = new MemberLocationResponder({ createHub: () => hub, locate: jest.fn().mockRejectedValue(new Error('gps')) });
    await responder.start();
    hub.request('r1');
    await jest.runAllTimersAsync();
    expect(hub.invoke).toHaveBeenCalledWith('ReportUnavailable', 'r1');
  });

  it('connects again after a drop or a failed start, until stopped', async () => {
    const hubs: FakeHub[] = [];
    const responder = new MemberLocationResponder({
      createHub: () => {
        const hub = new FakeHub();
        if (hubs.length === 0) hub.start.mockRejectedValueOnce(new Error('offline'));
        hubs.push(hub);
        return hub;
      },
      locate: jest.fn(),
    });
    await responder.start();
    expect(hubs).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(30_000);
    expect(hubs).toHaveLength(2);
    expect(hubs[1]!.start).toHaveBeenCalled();

    hubs[1]!.closed!(new Error('dropped'));
    await jest.advanceTimersByTimeAsync(30_000);
    expect(hubs).toHaveLength(3);

    await responder.stop();
    hubs[2]!.closed!();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(hubs).toHaveLength(3);
  });
});
