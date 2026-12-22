import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { MapsScreen } from '@/features/maps/MapsScreen';
import { pickSpreadsheet } from '@/features/files/pick';
import { getFreshFix } from '@/lib/location';

import { fail, ok, routeFetch, transfers, uploadReply } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({ useFocusEffect: jest.requireActual('react').useEffect }));
jest.mock('@/lib/location', () => ({ ...jest.requireActual('@/lib/location'), getFreshFix: jest.fn() }));
jest.mock('@/features/files/pick', () => ({
  pickSpreadsheet: jest.fn(),
  stageForUpload: jest.fn(async (_file: unknown, name: string) => `file:///cache/uploads/${name}`),
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));

const row = (plate: string, overrides: Record<string, unknown> = {}) => ({
  normalizedPlate: plate,
  vehicleType: 'كامري',
  district: 'السليمانية',
  street: 'التحلية',
  notes: null,
  recordedAt: '2026-11-01 10:00',
  recorderName: 'أحمد علي',
  locationLink: null,
  latitude: 24.71,
  longitude: 46.67,
  datafileName: 'الملز.xlsx',
  extraData: { الماركة: 'تويوتا', اللون: 'أبيض' },
  ...overrides,
});

const latest = (rows: unknown[]) => ok({ referralJobId: 'j1', carCount: 2, unresolvedCount: 1, preparedAt: '2026-12-05T10:00:00', rows });

const rows = [
  row('ابج1234'),
  row('سصع99', { latitude: 24.71, longitude: 46.67, recorderName: 'سارة' }),
  row('درس7', { latitude: 24.8, longitude: 46.7 }),
  row('هوي88', { latitude: null, longitude: null, street: 'العليا' }),
];

function server(extra: Parameters<typeof routeFetch>[0] = {}, group: unknown = { isInGroup: true, groupId: 'g1', groupName: 'الرياض' }) {
  return routeFetch({
    'GET /maps/latest': () => latest(rows),
    'GET /maps/uploaded-file': () => fail(404, 'مفيش ملف مرفوع لسه.'),
    'GET /Auth/me/group': () => ok(group),
    ...extra,
  });
}

const renderMaps = () =>
  renderSignedIn(
    <LocationGuardProvider>
      <MapsScreen />
    </LocationGuardProvider>,
  );

beforeEach(async () => {
  await signedInAs('User');
  jest.mocked(getFreshFix).mockResolvedValue({ latitude: 24.7, longitude: 46.65, accuracy: 5, timestamp: 1 });
});

describe('MapsScreen', () => {
  it('puts the cars on the map, one marker per spot, and opens the cars of a marker', async () => {
    server();
    await renderMaps();
    expect(await screen.findByText('3 سيارة على الخريطة')).toBeOnTheScreen();
    expect(screen.getByText('1 بدون إحداثيات، لا تظهر على الخريطة')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '2 سيارات في موقع واحد' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'سيارة د ر س 7' }));
    expect(await screen.findByText('تويوتا')).toBeOnTheScreen();
    expect(screen.getByText('الملز.xlsx')).toBeOnTheScreen();

    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'فتح في خرائط Google' }));
    expect(open).toHaveBeenCalledWith('https://www.google.com/maps/dir/?api=1&destination=24.8,46.7&travelmode=driving');
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق البطاقة' }));
    expect(screen.queryByText('تويوتا')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: '2 سيارات في موقع واحد' }));
    expect(screen.getByRole('button', { name: 'نسخ اللوحة س ص ع 99' })).toBeOnTheScreen();
  });

  it('shows only my cars with "سياراتي فقط"', async () => {
    server();
    await renderMaps();
    await screen.findByText('3 سيارة على الخريطة');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'سياراتي فقط' }));
    await fireEvent.press(screen.getByRole('button', { name: 'سيارات الفرز' }));
    expect(screen.getByRole('button', { name: 'تفاصيل ا ب ج 1234' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'تفاصيل س ص ع 99' })).toBeNull();
  });

  it('lists cars on the map and without coordinates, and sorts them by road distance', async () => {
    server();
    global.fetch = jest.fn(async (url: string) => {
      if (String(url).startsWith('https://router.project-osrm.org')) {
        return new Response(JSON.stringify({ code: 'Ok', distances: [[0, 9000, 1200]], durations: [[0, 900, 180]] }), { status: 200 });
      }
      if (String(url).includes('/Auth/me/group')) return ok({ isInGroup: true, groupId: 'g1', groupName: 'الرياض' });
      if (String(url).includes('/maps/uploaded-file')) return fail(404, 'x');
      return latest(rows);
    }) as unknown as typeof fetch;
    await renderMaps();
    await screen.findByText('3 سيارة على الخريطة');
    await fireEvent.press(screen.getByRole('button', { name: 'الأقرب لموقعي' }));
    expect(await screen.findByText('1.2 كم • 3 د')).toBeOnTheScreen();
    const order = screen.getAllByRole('button', { name: /^تفاصيل / }).map((b) => b.props.accessibilityLabel);
    expect(order).toEqual(['تفاصيل د ر س 7', 'تفاصيل ا ب ج 1234', 'تفاصيل س ص ع 99']);

    await fireEvent.press(screen.getByRole('tab', { name: 'بدون إحداثيات (1)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'تفاصيل ه و ي 88' }));
    expect(await screen.findByText('لا يوجد موقع لهذه السيارة في السجل')).toBeOnTheScreen();
  });

  it('says when there is no finished sort yet', async () => {
    server({ 'GET /maps/latest': () => fail(404, 'مفيش أي عملية فرز مكتملة لسه.') });
    await renderMaps();
    expect(await screen.findByText('لا توجد عملية فرز مكتملة بعد')).toBeOnTheScreen();
  });

  it('lets a user without a group upload the map file, choosing the sheet', async () => {
    server(
      {},
      { isInGroup: false, groupId: null, groupName: null },
    );
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/m.xlsx', name: 'خريطة.xlsx', size: 100 });
    transfers()
      .upload.mockResolvedValueOnce(
        uploadReply(200, {
          sheets: [
            { index: 0, name: 'ملخص', rowCount: 2, headers: [], suggestions: {}, headerRowIndex: 0 },
            { index: 1, name: 'السيارات', rowCount: 40, headers: [], suggestions: {}, headerRowIndex: 0 },
          ],
        }),
      )
      .mockResolvedValueOnce(uploadReply(200, { id: 'm1', fileName: 'خريطة.xlsx', rowCount: 40, carCount: 35, unresolvedCount: 5, uploadedAt: '2026-12-05T10:00:00', rows: [] }));
    await renderMaps();
    await fireEvent.press(await screen.findByRole('button', { name: 'رفع ملف خريطة' }));
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف إكسل' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'السيارات (40 صف)' }));
    expect(await screen.findByText('تم رفع ملف الخريطة: 35 سيارة على الخريطة.')).toBeOnTheScreen();
    expect(transfers().upload.mock.calls[1]![0]).toMatchObject({ fieldName: 'File', fields: { SheetIndex: '1' } });
  });

  it('hides the map file tools from a group member', async () => {
    server();
    await renderMaps();
    await fireEvent.press(await screen.findByRole('tab', { name: 'ملف الخريطة' }));
    expect(await screen.findByText('لا يوجد ملف خريطة مرفوع. يرفعه المشرف.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'رفع ملف خريطة' })).toBeNull());
  });
});
