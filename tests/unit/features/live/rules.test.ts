import {
  AudioBacklog,
  connectionLabel,
  countPlates,
  IDLE_STOP_MS,
  idleRemainingMs,
  mergePlates,
  pingQuality,
  sessionInfoProblem,
  upsertPlate,
  type LivePlate,
} from '@/features/live/rules';

import type { CheckRow, CheckSessionSummary, PlateResult } from '@/features/checks/rules';

const plate = (overrides: Partial<PlateResult> = {}): PlateResult => ({
  id: 1,
  normalizedPlate: 'ابج1234',
  vehicleType: null,
  isMatched: false,
  locationLink: null,
  checkedAt: '2026-12-05T09:00:00',
  bankName: null,
  vehicleTypeInCheckFile: null,
  ...overrides,
});

describe('pingQuality', () => {
  it('rates the round trip (contract 5)', () => {
    expect(pingQuality(80)).toEqual({ level: 'excellent', label: 'ممتاز' });
    expect(pingQuality(100)).toEqual({ level: 'ok', label: 'جيد' });
    expect(pingQuality(249)).toEqual({ level: 'ok', label: 'جيد' });
    expect(pingQuality(250)).toMatchObject({ level: 'weak', label: 'ضعيف' });
    expect(pingQuality(null)).toEqual({ level: 'offline', label: 'غير متصل' });
    // Nothing measured yet is not a lost connection.
    expect(pingQuality(undefined)).toEqual({ level: 'checking', label: 'جارٍ القياس' });
  });
});

describe('connectionLabel', () => {
  it('names the connection type', () => {
    expect(connectionLabel({ type: 'wifi', isConnected: true })).toBe('واي فاي');
    expect(connectionLabel({ type: 'cellular', isConnected: true, details: { cellularGeneration: '5g' } })).toBe('5G');
    expect(connectionLabel({ type: 'cellular', isConnected: true, details: { cellularGeneration: null } })).toBe('بيانات الهاتف');
    expect(connectionLabel({ type: 'none', isConnected: false })).toBe('غير متصل');
  });
});

describe('AudioBacklog', () => {
  it('keeps chunks while offline, dropping the oldest past its limit', () => {
    const backlog = new AudioBacklog(3);
    for (const n of [1, 2, 3, 4, 5]) backlog.push(new Uint8Array([n]));
    expect(backlog.dropped).toBe(2);
    expect(backlog.drain().map((c) => c[0])).toEqual([3, 4, 5]);
    expect(backlog.drain()).toEqual([]);
    expect(backlog.dropped).toBe(0);
  });
});

describe('upsertPlate', () => {
  it('adds new plates on top and replaces corrected ones in place (same id)', () => {
    let list = upsertPlate([], plate({ id: 1 }));
    list = upsertPlate(list, plate({ id: 2, normalizedPlate: 'سصع99' }));
    expect(list.map((p) => p.id)).toEqual([2, 1]);
    list = upsertPlate(list, plate({ id: 1, normalizedPlate: 'ابد1234', isMatched: true }));
    expect(list.map((p) => p.id)).toEqual([2, 1]);
    expect(list[1]).toMatchObject({ normalizedPlate: 'ابد1234', isMatched: true, edited: true });
    expect(list[0]?.edited).toBeFalsy();
  });
});

describe('idleRemainingMs', () => {
  it('counts 10 minutes from the last plate, or from the start', () => {
    expect(IDLE_STOP_MS).toBe(600_000);
    expect(idleRemainingMs({ startedAt: 0, lastPlateAt: null }, 60_000)).toBe(540_000);
    expect(idleRemainingMs({ startedAt: 0, lastPlateAt: 500_000 }, 560_000)).toBe(540_000);
    expect(idleRemainingMs({ startedAt: 0, lastPlateAt: null }, 700_000)).toBe(0);
  });

  it('does not count a plate checked by hand before the session', () => {
    expect(idleRemainingMs({ startedAt: 900_000, lastPlateAt: 100_000 }, 960_000)).toBe(540_000);
  });
});

const live = (overrides: Partial<LivePlate> = {}): LivePlate => ({ ...plate(), at: 500, sessionId: 's1', district: 'الملز', street: 'التحلية', recorderName: 'خالد', ...overrides });
const row = (overrides: Partial<CheckRow> = {}): CheckRow => ({
  id: 1,
  normalizedPlate: 'ابج1234',
  locationLink: null,
  checkedAt: '2026-12-05T09:00:00',
  district: null,
  street: null,
  recorderName: null,
  vehicleType: null,
  isMatched: false,
  ...overrides,
});

describe('mergePlates', () => {
  it('shows the plates on the phone until the server answers', () => {
    expect(mergePlates([live({ id: 2 }), live({ id: 1 })], [], null).map((p) => p.id)).toEqual([2, 1]);
  });

  it('puts plates newer than the server list with it, newest first, each once', () => {
    const merged = mergePlates(
      [live({ id: 3, checkedAt: '2026-12-05T09:02:00.5Z', at: 2_000 })],
      [row({ id: 2, checkedAt: '2026-12-05T09:01:00' }), row({ id: 3, checkedAt: '2026-12-05T09:02:00.5' }), row({ id: 1 })],
      1_000,
    );
    expect(merged.map((p) => p.id)).toEqual([3, 2, 1]);
    expect(merged[0]).toMatchObject({ district: 'الملز', street: 'التحلية', recorderName: 'خالد' });
  });

  it('takes the server row once it was read later, keeping the bank the server list leaves out', () => {
    const [first] = mergePlates([live({ isMatched: true, bankName: 'الراجحي', edited: true })], [row({ isMatched: true, district: 'العليا' })], 1_000);
    expect(first).toMatchObject({ district: 'العليا', bankName: 'الراجحي', edited: true });
    const [changed] = mergePlates([live({ bankName: 'الراجحي' })], [row({ normalizedPlate: 'ابد1234' })], 1_000);
    expect(changed?.bankName).toBeUndefined();
  });

  it('drops a plate the later server list no longer has', () => {
    expect(mergePlates([live()], [], 1_000)).toEqual([]);
  });
});

describe('countPlates', () => {
  const session = (id: string, totalPlates: number, matchedCount: number) => ({ id, totalPlates, matchedCount }) as CheckSessionSummary;

  it('adds up the sessions', () => {
    expect(countPlates([session('a', 5, 1), session('b', 3, 2)], 1_000, [])).toEqual({ total: 8, wanted: 3 });
  });

  it('counts a session from the phone while its plates are newer than the list', () => {
    const plates = [live({ id: 1, at: 900 }), live({ id: 2, at: 2_000, isMatched: true })];
    expect(countPlates([session('s1', 1, 0), session('b', 3, 2)], 1_000, plates)).toEqual({ total: 5, wanted: 3 });
    expect(countPlates([session('s1', 2, 1)], 3_000, plates)).toEqual({ total: 2, wanted: 1 });
  });

  it('counts what the phone has before the list arrives', () => {
    expect(countPlates([], null, [live({ isMatched: true })])).toEqual({ total: 1, wanted: 1 });
  });
});

describe('sessionInfoProblem', () => {
  it('keeps the server lengths', () => {
    expect(sessionInfoProblem({ recorderName: '', district: '', street: '', excelSheetName: '' })).toBeNull();
    expect(sessionInfoProblem({ recorderName: 'م'.repeat(201), district: '', street: '', excelSheetName: '' })).toBe(
      'اسم المسجل 200 حرف على الأكثر.',
    );
    expect(sessionInfoProblem({ recorderName: '', district: 'ح'.repeat(151), street: '', excelSheetName: '' })).toBe(
      'اسم الحي 150 حرفاً على الأكثر.',
    );
  });
});
