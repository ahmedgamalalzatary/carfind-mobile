import { fireEvent, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { RecordingsScreen } from '@/features/recording/RecordingsScreen';
import { alerts } from '@/lib/alerts';
import { getFreshFix } from '@/lib/location';

import { fail, ok, requestOf, routeFetch } from '../../../utils/api';
import { permissionsReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})) }));
jest.mock('@/lib/location', () => ({ ...jest.requireActual('@/lib/location'), getFreshFix: jest.fn() }));
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn() } }));

const row = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  normalizedPlate: 'ابج1234',
  rawPlate: 'ا ب ج 1234',
  notes: null,
  vehicleType: 'كامري',
  district: 'السليمانية',
  street: 'التحلية',
  recordedAt: '2026-12-05T08:00:00',
  locationLink: 'https://maps.google.com/?q=24.7,46.7',
  recorderName: 'خالد',
  sourceSessionId: 's1',
  appendedToDataFileId: null,
  isMatched: false,
  ...overrides,
});

const archive = (items: unknown[]) =>
  ok({ title: 'نسخة تسجيل 2026-12-05', items: { items, pageNumber: 1, pageSize: 50, totalCount: items.length, totalPages: 1 } });

const rows = [row(1), row(2, { normalizedPlate: 'سصع99', isMatched: true, notes: 'أمام البنك', street: 'العليا' })];

function server(extra: Parameters<typeof routeFetch>[0] = {}) {
  return routeFetch({
    'GET /recording-sessions': () => ok([]),
    'GET /recording-archive': () => archive(rows),
    ...extra,
  });
}

async function openArchive() {
  await renderSignedIn(
    <LocationGuardProvider>
      <RecordingsScreen />
    </LocationGuardProvider>,
  );
  await fireEvent.press(await screen.findByRole('tab', { name: 'تفريغ اللوحات المسجلة' }));
  await screen.findByText('نسخة تسجيل 2026-12-05');
}

beforeEach(async () => {
  await signedInAs('User');
  jest.mocked(getFreshFix).mockResolvedValue({ latitude: 24.7, longitude: 46.7, accuracy: 5, timestamp: 1 });
});

describe('Recording archive', () => {
  it('shows every row in a table, searchable and filterable', async () => {
    server();
    await openArchive();
    expect(screen.getByRole('button', { name: 'صف ا ب ج 1234' })).toBeOnTheScreen();
    expect(screen.getByText('أمام البنك')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'المطلوبة' }));
    expect(screen.queryByRole('button', { name: 'صف ا ب ج 1234' })).toBeNull();
    expect(screen.getByRole('button', { name: 'صف س ص ع 99' })).toBeOnTheScreen();
  });

  it('edits a row for the whole recording', async () => {
    const fetchMock = server({ 'PATCH /recording-archive/1': () => ok(true) });
    await openArchive();
    await fireEvent.press(screen.getByRole('button', { name: 'صف ا ب ج 1234' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تعديل' }));
    await fireEvent.changeText(screen.getByLabelText('الشارع'), 'التحلية الجديد');
    await fireEvent.changeText(screen.getByLabelText('ملاحظات'), 'عند الإشارة');
    await fireEvent.press(screen.getByRole('radio', { name: 'التسجيل كاملاً' }));
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('تم الحفظ وتطبيق الحي والشارع على التسجيل كاملاً.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([, init]) => init.method === 'PATCH');
    expect(requestOf(fetchMock, call).body).toEqual({
      rawPlate: 'ابج1234',
      vehicleType: 'كامري',
      district: 'السليمانية',
      street: 'التحلية الجديد',
      notes: 'عند الإشارة',
      recorderName: 'خالد',
      applyDistrictStreetToWholeSession: true,
    });
  });

  it('copies and deletes a row after confirming', async () => {
    const fetchMock = server({ 'DELETE /recording-archive/2': () => ok(true) });
    await openArchive();
    await fireEvent.press(screen.getByRole('button', { name: 'صف س ص ع 99' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'نسخ اللوحة' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('س ص ع 99');

    await fireEvent.press(screen.getByRole('button', { name: 'صف س ص ع 99' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حذف' }));
    expect(await screen.findByText('حذف الصف؟')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'حذف' }).at(-1)!);
    expect(await screen.findByText('تم حذف الصف.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/recording-archive/2') && init.method === 'DELETE')).toBe(true);
  });

  it('clears the whole archive after confirming', async () => {
    const fetchMock = server({ 'DELETE /recording-archive': () => ok(true) });
    await openArchive();
    await fireEvent.press(screen.getByRole('button', { name: 'مسح الكل' }));
    expect(await screen.findByText('مسح الأرشيف كله؟')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'مسح الكل' }).at(-1)!);
    expect(await screen.findByText('تم مسح الأرشيف.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/recording-archive') && init.method === 'DELETE')).toBe(true);
  });

  it('quick-adds a plate with the current position, and shows the result', async () => {
    const fetchMock = server({
      'POST /recording-sessions/manual-check': () =>
        ok({
          sessionId: 'm1',
          displayName: 'العليا',
          plate: { ...row(3), normalizedPlate: 'سصع99', isMatched: true, bankName: 'الراجحي', vehicleTypeInCheckFile: null },
        }),
    });
    await openArchive();
    await fireEvent.press(screen.getByRole('button', { name: 'إضافة لوحة' }));
    await fireEvent.changeText(await screen.findByLabelText('حروف اللوحة'), 'س ص ع 99');
    await fireEvent.press(screen.getByRole('button', { name: 'إضافة' }));
    expect(await screen.findByText('اكتب اسم المسجل.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('اسم المسجل *'), 'خالد');
    await fireEvent.changeText(screen.getByLabelText('الحي *'), 'الورود');
    await fireEvent.changeText(screen.getByLabelText('الشارع *'), 'العليا');
    await fireEvent.press(screen.getByRole('button', { name: 'إضافة' }));
    expect(await screen.findByText('تم رصد لوحة مطابقة!')).toBeOnTheScreen();
    expect(screen.getByText('الراجحي')).toBeOnTheScreen();
    expect(alerts.wanted).toHaveBeenCalled();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('manual-check'));
    expect(requestOf(fetchMock, call).body).toMatchObject({
      plateNumber: 'سصع99',
      recorderName: 'خالد',
      district: 'الورود',
      street: 'العليا',
      latitude: 24.7,
      longitude: 46.7,
    });
  });

  it('converts to a new data file with the suggested dated name', async () => {
    const fetchMock = server({
      'GET /Auth/me/permissions': () => ok(permissionsReply({ canUploadDataFiles: true })),
      'GET /data-files': () => ok({ header: {}, items: [] }),
      'POST /recording-archive/convert-to-data-file': () => fail(400, 'مفيش صفوف جديدة في الأرشيف لسه ما اتحوّلتش.'),
    });
    await openArchive();
    await fireEvent.press(screen.getByRole('button', { name: 'تحويل إلى ملف بيانات' }));
    const name = await screen.findByLabelText('اسم الملف الجديد');
    expect(name.props.value).toMatch(/^أرشيف تسجيلات \d{4}-\d{2}-\d{2}$/);
    await fireEvent.press(screen.getByRole('button', { name: 'تحويل' }));
    expect(await screen.findByText('لا توجد لوحات جديدة لم تُحوَّل من قبل.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('convert-to-data-file'));
    expect(requestOf(fetchMock, call).body).toEqual({ newDataFileName: name.props.value });
  });

  it('says when the archive is empty', async () => {
    server({ 'GET /recording-archive': () => archive([]) });
    await openArchive();
    expect(screen.getByText('الأرشيف فارغ')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'مسح الكل' })).toBeDisabled();
  });
});
