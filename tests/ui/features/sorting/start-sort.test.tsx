import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { LatestJobCard } from '@/features/sorting/LatestJobCard';
import { PASSWORD_NEEDED } from '@/features/sorting/ReferralFileSection';
import { BATCH_WARNING, NO_DATA_FILES, StartSortPanel } from '@/features/sorting/StartSortPanel';
import { useIncomingFile, useSortingStore } from '@/features/sorting/store';
import { pickSpreadsheet } from '@/features/files/pick';

import { fail, jsonResponse, ok, requestOf, routeFetch, transfers, uploadReply } from '../../../utils/api';
import { checkFile, dataFile, dataFilesReply, permissionsReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('@/features/files/pick', () => ({
  pickSpreadsheet: jest.fn(),
  stageForUpload: jest.fn(async (_file: unknown, name: string) => `file:///cache/uploads/${name}`),
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ name: '1', type: 'text/csv' })),
}));

const job = (overrides: Record<string, unknown> = {}) => ({
  id: 'j1',
  filterType: 'New',
  sourceType: 'DirectPaste',
  status: 'Processing',
  totalReferralPlates: 120,
  skippedPlatesCount: 0,
  matchedPlatesCount: 0,
  unmatchedPlatesCount: 0,
  createdAt: '2026-12-05T10:00:00',
  ...overrides,
});

const sheets = [
  {
    index: 0,
    name: 'الإحالة',
    rowCount: 120,
    headers: ['الرقم', 'اللوحة', 'اللون'],
    suggestions: { plateColumnIndex: 1, colorColumnHeader: 'اللون', vehicleTypeColumnHeader: null, modelColumnHeader: null },
    headerRowIndex: 0,
  },
  {
    index: 1,
    name: 'ملخص',
    rowCount: 3,
    headers: ['أ', 'ب'],
    suggestions: { plateColumnIndex: null, colorColumnHeader: null, vehicleTypeColumnHeader: null, modelColumnHeader: null },
    headerRowIndex: 0,
  },
];

function server(extra: Parameters<typeof routeFetch>[0] = {}, permissions: Record<string, unknown> = {}) {
  return routeFetch({
    'GET /Auth/me/permissions': () => ok(permissionsReply(permissions)),
    'GET /data-files': () => ok(dataFilesReply([dataFile()])),
    'GET /check-files': () => ok([checkFile()]),
    'GET /referral-jobs': () => ok({ items: [], totalCount: 0, page: 1, pageSize: 1 }),
    ...extra,
  });
}

const renderPanel = () => renderSignedIn(<StartSortPanel />);

beforeEach(async () => {
  await signedInAs('User');
  useSortingStore.setState({ watchingJobId: null, hiddenJobId: null });
  useIncomingFile.setState({ uri: null });
});

describe('StartSortPanel', () => {
  it('explains when the account may not sort', async () => {
    server({}, { canSort: false });
    await renderPanel();
    expect(await screen.findByText(/صلاحية الفرز غير مفعلة/)).toBeOnTheScreen();
    expect(screen.queryByRole('tab', { name: 'لصق لوحات' })).toBeNull();
  });

  it('warns when there is no data file to sort against', async () => {
    server({ 'GET /data-files': () => ok(dataFilesReply([])) });
    await renderPanel();
    expect(await screen.findByText(NO_DATA_FILES)).toBeOnTheScreen();
  });

  it('counts pasted plates as they are typed and starts a full sort with one plate per line', async () => {
    const fetchMock = server({ 'POST /referral-jobs/paste': () => ok('j9') });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('radio', { name: 'فرز كلي' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'لصق لوحات' }));
    await fireEvent.changeText(screen.getByLabelText('اللوحات'), 'ا ب ج 1234، سصع99\nا ب ج 1234');
    expect(screen.getByText('تم التعرف على 2 لوحة')).toBeOnTheScreen();
    expect(screen.getByText('سصع99')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'بدء الفرز' }));
    await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('j9'));
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('/paste'));
    expect(requestOf(fetchMock, call).body).toEqual({ filterType: 'Full', platesText: 'ا ب ج 1234\nسصع99' });
  });

  it('reads a referral file, lets the user pick sheets and columns, then uploads the choices', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'إحالة.xlsx', size: 100 });
    transfers()
      .upload.mockResolvedValueOnce(uploadReply(200, { sheets }))
      .mockResolvedValueOnce(uploadReply(200, 'j7'));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'اختيار ملف الإحالة' }));

    expect(await screen.findByRole('checkbox', { name: 'الإحالة (120 صف)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'اللوحة' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'اللون' })).toBeChecked();
    expect(transfers().upload).toHaveBeenCalledWith(
      expect.objectContaining({ url: expect.stringContaining('/referral-jobs/upload/inspect'), fileUri: 'file:///cache/uploads/إحالة.xlsx' }),
    );

    await fireEvent.press(screen.getByRole('checkbox', { name: 'ملخص (3 صف)' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'ملاحظات' }));
    await fireEvent.press(screen.getByRole('button', { name: 'بدء الفرز' }));

    await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('j7'));
    const upload = transfers().upload.mock.calls[1]![0] as { url: string; fieldName: string; fields: Record<string, string> };
    expect(upload.url).toMatch(/\/referral-jobs\/upload$/);
    expect(upload.fieldName).toBe('File');
    expect(upload.fields).toEqual({
      FilterType: 'New',
      'Sheets[0].SheetIndex': '0',
      'Sheets[0].PlateColumnIndex': '1',
      'Sheets[0].HeaderRowIndex': '0',
      'SelectedReferralColumns[0]': 'اللون',
      'SelectedHistoricalColumns[0]': 'VehicleType',
      'SelectedHistoricalColumns[1]': 'Location',
      'SelectedHistoricalColumns[2]': 'Street',
      'SelectedHistoricalColumns[3]': 'District',
      'SelectedHistoricalColumns[4]': 'RecordedAt',
      'SelectedHistoricalColumns[5]': 'RecorderName',
    });
  });

  it('asks for the password of an encrypted file and reads it again with it', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'r.xlsx', size: 100 });
    transfers()
      .upload.mockResolvedValueOnce({
        status: 500,
        body: JSON.stringify({ success: false, message: 'An error occurred while processing your request.', data: null, errors: ['Invalid password'], statusCode: 500 }),
      })
      .mockResolvedValueOnce(uploadReply(200, { sheets }));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'اختيار ملف الإحالة' }));
    expect(await screen.findByText(PASSWORD_NEEDED)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('كلمة مرور الملف'), '1234');
    await fireEvent.press(screen.getByRole('button', { name: 'قراءة الملف' }));
    expect(await screen.findByRole('checkbox', { name: 'الإحالة (120 صف)' })).toBeOnTheScreen();
    expect((transfers().upload.mock.calls[1]![0] as { url: string }).url).toContain('password=1234');
  });

  it('takes a file opened from another app, named from its type', async () => {
    server();
    transfers().upload.mockResolvedValueOnce(uploadReply(200, { sheets }));
    useIncomingFile.setState({ uri: 'content://downloads/document/7' });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'استخدام الملف' }));
    expect(await screen.findByRole('checkbox', { name: 'الإحالة (120 صف)' })).toBeOnTheScreen();
    expect(transfers().upload).toHaveBeenCalledWith(expect.objectContaining({ fileUri: 'file:///cache/uploads/ملف إحالة.csv' }));
    expect(useIncomingFile.getState().uri).toBeNull();
  });

  it('keeps the file source after taking an incoming file, even when another source was chosen', async () => {
    server();
    let ready: (value: { status: number; body: string }) => void = () => undefined;
    transfers().upload.mockImplementationOnce(() => new Promise((resolve) => (ready = resolve)));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('tab', { name: 'لصق لوحات' }));
    await act(() => useIncomingFile.setState({ uri: 'content://downloads/document/7' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'استخدام الملف' }));
    await act(async () => ready(uploadReply(200, { sheets })));
    expect(await screen.findByRole('checkbox', { name: 'الإحالة (120 صف)' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'ملف إحالة' })).toBeSelected();
  });

  it('does not take an incoming file while another file is being read', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'r.xlsx', size: 100 });
    let ready: (value: { status: number; body: string }) => void = () => undefined;
    transfers().upload.mockImplementationOnce(() => new Promise((resolve) => (ready = resolve)));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'اختيار ملف الإحالة' }));
    await act(() => useIncomingFile.setState({ uri: 'content://downloads/document/7' }));
    expect(screen.getByText('فُتح ملف إحالة من تطبيق آخر.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'استخدام الملف' })).toBeNull();
    await act(async () => ready(uploadReply(200, { sheets })));
    expect(await screen.findByRole('button', { name: 'استخدام الملف' })).toBeOnTheScreen();
  });

  it('sorts the active check file, and is locked without one', async () => {
    const fetchMock = server({ 'POST /referral-jobs/from-check-file': () => ok('j3') });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('tab', { name: 'ملف التشييك' }));
    expect(await screen.findByText('ملف التشييك النشط: المجمع ديسمبر.xlsx')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'فرز ملف التشييك النشط' }));
    await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('j3'));
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/referral-jobs/from-check-file'))).toBe(true);
  });

  it('sorts the latest certificate batch once it is ready, with the warning', async () => {
    const batch = { batchNo: 12, createdAt: '2026-12-05T06:00:00', total: 40, extracted: 38, needsReview: 1, failed: 1, pending: 0, isReady: true };
    const fetchMock = server({
      'GET /certificates/batches/latest': () => ok(batch),
      'POST /certificates/sort': () =>
        ok({ referralJobId: 'j5', batchNo: 12, platesSent: 37, duplicatePlates: 1, skippedWithoutPlate: 1, skippedFailed: 1 }),
    });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('tab', { name: 'دفعة شهادات' }));
    expect(screen.getByText(BATCH_WARNING)).toBeOnTheScreen();
    expect(await screen.findByText('40 شهادة • 38 مستخرجة • 0 متبقية')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'فرز الدفعة' }));
    expect(await screen.findByText('أُرسلت 37 لوحة من الدفعة 12 (1 مكررة)، وتُركت 2 شهادة بلا لوحة صالحة.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.endsWith('/certificates/sort'));
    expect(requestOf(fetchMock, call).body).toEqual({ batchNo: 12, filterType: 'New' });
  });

  it('keeps a batch still processing locked', async () => {
    server({
      'GET /certificates/batches/latest': () =>
        ok({ batchNo: 13, createdAt: '2026-12-05T06:00:00', total: 40, extracted: 20, needsReview: 0, failed: 0, pending: 20, isReady: false }),
    });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('tab', { name: 'دفعة شهادات' }));
    expect(await screen.findByText('الدفعة ما زالت قيد المعالجة؛ انتظر حتى تكتمل.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'فرز الدفعة' })).toBeDisabled();
  });

  it('shows the server refusal', async () => {
    server({ 'POST /referral-jobs/paste': () => fail(403, 'ليس لديك صلاحية الفرز على أي ملف بيانات.') });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('tab', { name: 'لصق لوحات' }));
    await fireEvent.changeText(screen.getByLabelText('اللوحات'), 'ابج1234');
    await fireEvent.press(screen.getByRole('button', { name: 'بدء الفرز' }));
    expect(await screen.findByText('ليس لديك صلاحية الفرز على أي ملف بيانات.')).toBeOnTheScreen();
  });
});

describe('LatestJobCard', () => {
  it('announces the end of the job started here, copies the matched plates, and hides', async () => {
    jest.useFakeTimers();
    let status = 'Processing';
    routeFetch({
      'GET /referral-jobs': () =>
        ok({ items: [job({ status, matchedPlatesCount: status === 'Completed' ? 2 : 0, unmatchedPlatesCount: 118 })], totalCount: 1, page: 1, pageSize: 1 }),
      'GET /referral-jobs/j1/results': () =>
        ok({
          selectedHistoricalColumns: [],
          selectedReferralColumns: [],
          groups: [{ dataFileId: 'f', dataFileName: 'x', sortOrder: 1, rows: [{ normalizedPlate: 'ابج1234' }, { normalizedPlate: 'سصع99' }] }],
        }),
    });
    useSortingStore.getState().watch('j1');
    await renderSignedIn(<LatestJobCard />);
    expect(await screen.findByText('جارٍ فرز 120 لوحة…')).toBeOnTheScreen();

    status = 'Completed';
    await act(() => jest.advanceTimersByTimeAsync(2_100));
    expect(await screen.findByText('اكتملت معالجة مهمة الفرز بنجاح! تم العثور على 2 لوحة مطابقة من أصل 120')).toBeOnTheScreen();
    expect(useSortingStore.getState().watchingJobId).toBeNull();
    jest.useRealTimers();

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ النتائج' }));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ا ب ج 1234\nس ص ع 99'));

    await fireEvent.press(screen.getByRole('button', { name: 'إخفاء' }));
    expect(screen.queryByLabelText('آخر عملية فرز')).toBeNull();
  });

  it('shows nothing before the first job', async () => {
    routeFetch({ 'GET /referral-jobs': () => jsonResponse(200, { success: true, data: { items: [], totalCount: 0, page: 1, pageSize: 1 } }) });
    await renderSignedIn(<LatestJobCard />);
    await waitFor(() => expect(screen.queryByLabelText('آخر عملية فرز')).toBeNull());
  });
});
