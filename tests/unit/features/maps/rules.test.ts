import {
  canManageMapFile,
  estimateByLine,
  filterCars,
  fitBounds,
  formatDistance,
  groupBySpot,
  mineOnly,
  straightKm,
  toCars,
  type MapRow,
} from '@/features/maps/rules';
import { distancesFrom, OSRM_URL } from '@/features/maps/routing';

const row = (overrides: Partial<MapRow> = {}): MapRow => ({
  normalizedPlate: 'ابج1234',
  vehicleType: 'كامري',
  district: 'السليمانية',
  street: 'التحلية',
  notes: null,
  recordedAt: '2026-11-01 10:00',
  recorderName: 'خالد',
  locationLink: null,
  latitude: 24.7,
  longitude: 46.7,
  datafileName: 'الملز.xlsx',
  extraData: { الماركة: 'تويوتا', اللون: '' },
  ...overrides,
});

describe('map cars', () => {
  it('keeps usable coordinates only, the source and the filled extra columns', () => {
    const [a, b, c] = toCars([row(), row({ latitude: 0, longitude: 0 }), row({ latitude: null })]);
    expect(a).toMatchObject({ latitude: 24.7, source: 'الملز.xlsx', extra: [['الماركة', 'تويوتا']] });
    expect(b!.latitude).toBeNull();
    expect(c!.longitude).toBeNull();
  });

  it('groups cars at the same spot', () => {
    const cars = toCars([row(), row({ normalizedPlate: 'سصع99', latitude: 24.700001 }), row({ latitude: 24.8 }), row({ latitude: null })]);
    const spots = groupBySpot(cars);
    expect(spots.map((s) => s.cars.length)).toEqual([2, 1]);
  });

  it('searches plate, street and district, and keeps my pins', () => {
    const cars = toCars([row(), row({ normalizedPlate: 'سصع99', street: 'العليا', recorderName: 'سارة' })]);
    expect(filterCars(cars, 'س ص ع').map((c) => c.plate)).toEqual(['سصع99']);
    expect(filterCars(cars, 'العليا')).toHaveLength(1);
    expect(mineOnly(cars, ' سارة ').map((c) => c.plate)).toEqual(['سصع99']);
    expect(mineOnly(cars, '')).toEqual([]);
  });

  it('measures, estimates and formats distances', () => {
    expect(straightKm({ latitude: 24.7, longitude: 46.7 }, { latitude: 24.71, longitude: 46.7 })).toBeCloseTo(1.11, 1);
    const estimate = estimateByLine({ latitude: 24.7, longitude: 46.7 }, { latitude: 24.71, longitude: 46.7 });
    expect(estimate.km).toBeCloseTo(1.45, 1);
    expect(formatDistance({ km: 2.34, minutes: 4.6, byRoad: true })).toBe('2.3 كم • 5 د');
    expect(formatDistance({ km: 12.6, minutes: 0.2, byRoad: false })).toBe('13 كم • 1 د (تقريباً)');
  });

  it('fits every point in a box with a margin, west-south-east-north', () => {
    expect(fitBounds([])).toBeNull();
    const box = fitBounds([{ latitude: 24, longitude: 46 }, { latitude: 25, longitude: 47 }])!;
    [45.85, 23.85, 47.15, 25.15].forEach((v, i) => expect(box[i]).toBeCloseTo(v, 6));
  });

  it('keeps a single point from zooming in all the way', () => {
    const box = fitBounds([{ latitude: 24, longitude: 46 }])!;
    [45.995, 23.995, 46.005, 24.005].forEach((v, i) => expect(box[i]).toBeCloseTo(v, 6));
  });

  it('lets admins and users without a group manage the map file', () => {
    expect(canManageMapFile('Admin', true)).toBe(true);
    expect(canManageMapFile('User', true)).toBe(false);
    expect(canManageMapFile('User', false)).toBe(true);
  });
});

describe('distancesFrom', () => {
  const origin = { latitude: 24.7, longitude: 46.7 };
  const targets = [
    { key: 'a', latitude: 24.71, longitude: 46.7 },
    { key: 'b', latitude: 24.72, longitude: 46.7 },
  ];

  it('asks OSRM for one table and reads the road distance and time', async () => {
    const fetchImpl = jest.fn(async (_url: string) =>
      new Response(JSON.stringify({ code: 'Ok', distances: [[0, 2300, null]], durations: [[0, 300, null]] }), { status: 200 }),
    );
    const result = await distancesFrom(origin, targets, fetchImpl as unknown as typeof fetch);
    expect(String(fetchImpl.mock.calls[0]![0])).toBe(
      `${OSRM_URL}/table/v1/driving/46.700000,24.700000;46.700000,24.710000;46.700000,24.720000?sources=0&annotations=distance,duration`,
    );
    expect(result.get('a')).toEqual({ km: 2.3, minutes: 5, byRoad: true });
    expect(result.get('b')).toMatchObject({ byRoad: false });
  });

  it('falls back to the straight-line estimate when the server fails', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const result = await distancesFrom(origin, targets, fetchImpl as unknown as typeof fetch);
    expect(result.get('a')).toMatchObject({ byRoad: false });
    expect(result.get('a')!.km).toBeCloseTo(1.45, 1);
  });
});
