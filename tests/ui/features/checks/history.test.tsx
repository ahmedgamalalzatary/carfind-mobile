import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { CheckHistoryScreen } from '@/features/checks/CheckHistoryScreen';

import { fail, ok, requestOf, routeFetch, transfers } from '../../../utils/api';
import { dataFile, dataFilesReply, permissionsReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn, settleQueries } from '../../../utils/render';

jest.mock('@/features/files/pick', () => ({
  pickSpreadsheet: jest.fn(),
  stageForUpload: jest.fn(),
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));

const session = (overrides: Record<string, unknown> = {}) => ({
  id: 's1',
  displayName: 'شارع التحلية',
  recorderName: 'خالد',
  status: 'Completed',
  totalPlates: 2,
  matchedCount: 1,
  unmatchedCount: 1,
  startedAt: '2026-12-05T08:00:00',
  endedAt: '2026-12-05T08:30:00',
  ...overrides,
});

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  normalizedPlate: 'ابج1234',
  locationLink: null,
  checkedAt: '2026-12-05T08:10:00',
  district: 'الملز',
  street: 'التحلية',
  recorderName: 'خالد',
  vehicleType: 'كامري',
  isMatched: false,
  ...overrides,
});

const page = (items: unknown[], totalCount = items.length, totalPages = 1) => ({ items, pageNumber: 1, pageSize: 50, totalCount, totalPages });

function server(extra: Record<string, (r: { query: URLSearchParams; body: unknown }) => Response> = {}, sessions = [session()]) {
  return routeFetch({
    'GET /check-sessions': () => ok(sessions),
    'GET /check-sessions/s1/plates': () => ok(page([row(), row({ id: 2, normalizedPlate: 'سصع99', isMatched: true })])),
    'GET /check-sessions/plates': () => ok(page([row(), row({ id: 2, normalizedPlate: 'سصع99', isMatched: true })], 120, 3)),
    'GET /Auth/me/permissions': () => ok(permissionsReply({ canUploadDataFiles: true })),
    'GET /data-files': () => ok(dataFilesReply([dataFile()])),
    ...extra,
  });
}

const called = (fetchMock: jest.Mock, method: string, end: string) =>
  fetchMock.mock.calls.findIndex(([url, init]: [string, RequestInit]) => url.split('?')[0]!.endsWith(end) && (init.method ?? 'GET') === method);

beforeEach(() => signedInAs('User'));
// Lists refetch after every change, and FlatList renders in batches: let all of it land inside the test.
afterEach(settleQueries);

describe('CheckHistoryScreen: sessions', () => {
  it('lists sessions with status and totals, and opens their plates', async () => {
    server();
    await renderSignedIn(<CheckHistoryScreen />);
    expect(await screen.findByText('شارع التحلية')).toBeOnTheScreen();
    expect(screen.getByText('مكتملة')).toBeOnTheScreen();
    expect(screen.getByText('2 لوحة • 1 مطلوبة • 1 سليمة')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'عرض لوحات شارع التحلية' }));
    expect(await screen.findByText('ا ب ج 1234')).toBeOnTheScreen();
    expect(screen.getByText('س ص ع 99')).toBeOnTheScreen();
  });

  it('locks delete for a session that still records', async () => {
    server({}, [session({ status: 'Recording' })]);
    await renderSignedIn(<CheckHistoryScreen />);
    const card = await screen.findByLabelText('جلسة شارع التحلية');
    expect(within(card).getByText(/الجلسة ما زالت تعمل/)).toBeOnTheScreen();
    expect(within(card).getByRole('button', { name: 'حذف' })).toBeDisabled();
  });

  it('exports the selected sessions as one file', async () => {
    const fetchMock = server({ 'POST /check-sessions/multi-export': () => new Response(new Uint8Array([1, 2]), { status: 200 }) }, [
      session(),
      session({ id: 's2', displayName: 'حي النرجس' }),
    ]);
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تحديد جلسات' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'تحديد شارع التحلية' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'تحديد حي النرجس' }));
    await fireEvent.press(screen.getByRole('button', { name: 'تصدير المحدد (2)' }));

    expect(await screen.findByRole('button', { name: 'مشاركة' })).toBeOnTheScreen();
    expect(requestOf(fetchMock, called(fetchMock, 'POST', '/check-sessions/multi-export')).body).toEqual({ sessionIds: ['s1', 's2'] });
    expect(transfers().writeFile).toHaveBeenCalledWith(expect.stringMatching(/جلسات التشييك .*\.xlsx$/), new Uint8Array([1, 2]));
  });

  it('deletes a session after confirming', async () => {
    const fetchMock = server({ 'DELETE /check-sessions/s1': () => ok(true) });
    await renderSignedIn(<CheckHistoryScreen />);
    const card = await screen.findByLabelText('جلسة شارع التحلية');
    await fireEvent.press(within(card).getByRole('button', { name: 'حذف' }));
    expect(await screen.findByText('حذف الجلسة؟')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'حذف' }).at(-1)!);
    expect(await screen.findByText('تم حذف الجلسة.')).toBeOnTheScreen();
    expect(called(fetchMock, 'DELETE', '/check-sessions/s1')).toBeGreaterThanOrEqual(0);
  });

  it('deletes all sessions after confirming and reports the count', async () => {
    server({ 'DELETE /check-sessions': () => ok(3) });
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'حذف الكل' }));
    expect(await screen.findByText('حذف كل جلسات التشييك؟')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'حذف الكل' }).at(-1)!);
    expect(await screen.findByText('تم حذف 3 جلسة.')).toBeOnTheScreen();
  });
});

describe('CheckHistoryScreen: plates', () => {
  it('filters the page to wanted plates and pages through the rest', async () => {
    const fetchMock = server();
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'كل اللوحات' }));
    expect(await screen.findByText('ا ب ج 1234')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'المطلوبة' }));
    expect(screen.queryByText('ا ب ج 1234')).toBeNull();
    expect(screen.getByText('س ص ع 99')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'التالية' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => url.includes('/check-sessions/plates?') && url.includes('page=2'))).toBe(true),
    );
    expect(await screen.findByText('الصفحة 2 من 3')).toBeOnTheScreen();
  });

  it('edits a row and applies district and street to the whole session', async () => {
    const fetchMock = server({ 'PUT /check-sessions/plates/1': () => ok(true) });
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'كل اللوحات' }));
    const card = await screen.findByLabelText('لوحة ا ب ج 1234');
    await fireEvent.press(within(card).getByRole('button', { name: 'تعديل' }));

    await fireEvent.changeText(screen.getByLabelText('رقم اللوحة'), 'ا ب د 1234');
    await fireEvent.press(screen.getByRole('radio', { name: 'الجلسة كاملة' }));
    await fireEvent.changeText(screen.getByLabelText('الشارع'), '');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(screen.getByText('أدخل الحي والشارع لتطبيقهما على الجلسة كاملة.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('الشارع'), 'العليا');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('تم حفظ اللوحة وتطبيق الحي والشارع على الجلسة كاملة.')).toBeOnTheScreen();
    expect(requestOf(fetchMock, called(fetchMock, 'PUT', '/check-sessions/plates/1')).body).toEqual({
      rawPlate: 'ابد1234',
      vehicleType: 'كامري',
      district: 'الملز',
      street: 'العليا',
      applyDistrictStreetToWholeSession: true,
    });
  });

  it('shows the server refusal for a row of a running session', async () => {
    server({ 'DELETE /check-sessions/plates/1': () => fail(409, 'الجلسة لسه شغالة — أوقفها الأول قبل الحذف.') });
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'كل اللوحات' }));
    const card = await screen.findByLabelText('لوحة ا ب ج 1234');
    await fireEvent.press(within(card).getByRole('button', { name: 'حذف' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'حذف' }).at(-1)!);
    expect(await screen.findByText('الجلسة لسه شغالة — أوقفها الأول قبل الحذف.')).toBeOnTheScreen();
  });
});

describe('CheckHistoryScreen: convert to data file', () => {
  it('creates a new data file with the suggested name and reports the count', async () => {
    const fetchMock = server({ 'POST /check-sessions/convert-to-data-file': () => ok({ dataFileId: 'f9', appendedCount: 37 }) });
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تحويل إلى ملف بيانات' }));
    expect(screen.getByLabelText('اسم الملف الجديد')).toHaveDisplayValue(/^لوحات تشييك \d{4}-\d{2}-\d{2}$/);
    await fireEvent.press(screen.getByRole('button', { name: 'تحويل' }));
    expect(await screen.findByText('أُضيفت 37 لوحة إلى ملف البيانات.')).toBeOnTheScreen();
    expect(requestOf(fetchMock, called(fetchMock, 'POST', '/convert-to-data-file')).body).toEqual({
      newDataFileName: expect.stringMatching(/^لوحات تشييك /),
    });
  });

  it('appends to an existing file and says plainly when nothing is new', async () => {
    const fetchMock = server({
      'POST /check-sessions/convert-to-data-file': () => fail(400, 'مفيش صفوف جديدة في التشييك لسه ما اتحوّلتش.'),
    });
    await renderSignedIn(<CheckHistoryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تحويل إلى ملف بيانات' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'إضافة إلى ملف موجود' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حي الملز.xlsx (1,200)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'تحويل' }));
    expect(await screen.findByText('لا توجد لوحات جديدة لم تُحوَّل من قبل.')).toBeOnTheScreen();
    expect(requestOf(fetchMock, called(fetchMock, 'POST', '/convert-to-data-file')).body).toEqual({ existingDataFileId: 'f1' });
  });
});
