import {
  AudioBacklog,
  connectionLabel,
  IDLE_STOP_MS,
  idleRemainingMs,
  pingQuality,
  sessionInfoProblem,
  upsertPlate,
} from '@/features/live/rules';

import type { PlateResult } from '@/features/checks/rules';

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
