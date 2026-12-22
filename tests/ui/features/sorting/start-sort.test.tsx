import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { NO_DATA_FILES, SortingPage } from '@/features/sorting/SortingPage';
import { useIncomingFile, useSortingStore } from '@/features/sorting/store';
import { PASSWORD_NEEDED } from '@/features/sorting/useSortForm';
import { pickSpreadsheet } from '@/features/files/pick';

import { fail, ok, requestOf, routeFetch, transfers, uploadReply } from '../../../utils/api';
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

const renderPanel = () => renderSignedIn(<SortingPage />);
const ALL_COLUMNS = ['VehicleType', 'Notes', 'Location', 'Street', 'District', 'RecordedAt', 'RecorderName'];

beforeEach(async () => {
  await signedInAs('User');
  useSortingStore.setState({ watchingJobId: null, hiddenJobId: null });
  useIncomingFile.setState({ uri: null });
});

describe('SortingPage', () => {
  it('explains when the account may not sort', async () => {
    server({}, { canSort: false });
    await renderPanel();
    expect(await screen.findByText(/صلاحية الفرز غير مفعلة/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('اللوحات')).toBeNull();
    expect(screen.getByRole('button', { name: 'غير مصرح بالفرز' })).toBeDisabled();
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
    await fireEvent.changeText(screen.getByLabelText('اللوحات'), 'ا ب ج 1234، سصع99\nا ب ج 1234');
    expect(screen.getByText('تم رصد 2 لوحة جاهزة للفرز')).toBeOnTheScreen();
    expect(screen.getByText('سصع99')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'بدء فرز كلي' }));
    await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('j9'));
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('/paste'));
    expect(requestOf(fetchMock, call).body).toEqual({ filterType: 'Full', platesText: 'ا ب ج 1234\nسصع99', selectedHistoricalColumns: ALL_COLUMNS });
  });

  it('reads a referral file, lets the user pick sheets and columns, then uploads the choices', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'إحالة.xlsx', size: 100 });
    transfers()
      .upload.mockResolvedValueOnce(uploadReply(200, { sheets }))
      .mockResolvedValueOnce(uploadReply(200, 'j7'));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'اضغط لرفع ملف الإحالة' }));

    expect(await screen.findByText('[2] اللوحة')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تحديد أوراق' }));
    expect(screen.getByRole('checkbox', { name: 'الإحالة (120 صف)' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'اللون' })).toBeChecked();
    expect(transfers().upload).toHaveBeenCalledWith(
      expect.objectContaining({ url: expect.stringContaining('/referral-jobs/upload/inspect'), fileUri: 'file:///cache/uploads/إحالة.xlsx' }),
    );

    await fireEvent.press(screen.getByRole('checkbox', { name: 'ملخص (3 صف)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'أعمدة الداتا' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'الملاحظات' }));
    await fireEvent.press(screen.getByRole('button', { name: 'بدء فرز الإحالة (فرز جديد)' }));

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

  describe('a file the server kept after reading it', () => {
    const read = async (start: () => Response, fileAnswer?: ReturnType<typeof uploadReply>) => {
      const fetchMock = server({ 'POST /referral-jobs/upload': start });
      jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'r.xlsx', size: 100 });
      transfers().upload.mockResolvedValueOnce(uploadReply(200, { sheets, uploadId: 'up1', expiresAt: '2026-12-22T12:00:00Z' }));
      if (fileAnswer) transfers().upload.mockResolvedValueOnce(fileAnswer);
      await renderPanel();
      await fireEvent.press(await screen.findByRole('button', { name: 'اضغط لرفع ملف الإحالة' }));
      await screen.findByText('[2] اللوحة');
      const sentBefore = transfers().upload.mock.calls.length;
      await fireEvent.press(screen.getByRole('button', { name: 'بدء فرز الإحالة (فرز جديد)' }));
      return { fetchMock, uploadsAfter: () => transfers().upload.mock.calls.length - sentBefore };
    };

    it('starts from it without sending the file again', async () => {
      const { fetchMock, uploadsAfter } = await read(() => ok('up1'));
      await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('up1'));
      const call = fetchMock.mock.calls.findIndex(([url]) => url.endsWith('/referral-jobs/upload'));
      expect(requestOf(fetchMock, call).body).toMatchObject({ UploadId: 'up1', FilterType: 'New', 'Sheets[0].PlateColumnIndex': '1' });
      expect(uploadsAfter()).toBe(0);
    });

    it('sends the file when the server no longer has it', async () => {
      const { uploadsAfter } = await read(() => fail(410, 'انتهت صلاحية الملف أو لم يعد متاحًا. ارفعه مرة أخرى.', ['UPLOAD_EXPIRED_OR_MISSING']), uploadReply(200, 'j7'));
      await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('j7'));
      expect(uploadsAfter()).toBe(1);
    });

    it('follows the job a lost answer already started', async () => {
      const { uploadsAfter } = await read(() => fail(409, 'تم إنشاء عملية الفرز لهذا الملف بالفعل.', ['UPLOAD_ALREADY_CONSUMED']));
      await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('up1'));
      expect(uploadsAfter()).toBe(0);
    });
  });

  it('asks for the password when the server says it is needed or wrong', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'r.xlsx', size: 100 });
    transfers().upload.mockResolvedValueOnce(uploadReply(400, null, 'كلمة مرور الملف مطلوبة أو غير صحيحة.'));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'اضغط لرفع ملف الإحالة' }));
    expect(await screen.findByText(PASSWORD_NEEDED)).toBeOnTheScreen();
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
    await fireEvent.press(await screen.findByRole('button', { name: 'اضغط لرفع ملف الإحالة' }));
    expect(await screen.findByText(PASSWORD_NEEDED)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('كلمة مرور ملف الإحالة'), '1234');
    await fireEvent.press(screen.getByRole('button', { name: 'تأكيد كلمة مرور ملف الإحالة' }));
    expect(await screen.findByText('[2] اللوحة')).toBeOnTheScreen();
    expect((transfers().upload.mock.calls[1]![0] as { url: string }).url).toContain('password=1234');
  });

  it('takes a file opened from another app, named from its type', async () => {
    server();
    transfers().upload.mockResolvedValueOnce(uploadReply(200, { sheets }));
    useIncomingFile.setState({ uri: 'content://downloads/document/7' });
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'استخدام الملف' }));
    expect(await screen.findByText('[2] اللوحة')).toBeOnTheScreen();
    expect(transfers().upload).toHaveBeenCalledWith(expect.objectContaining({ fileUri: 'file:///cache/uploads/ملف إحالة.csv' }));
    expect(useIncomingFile.getState().uri).toBeNull();
  });

  it('comes back from the history for a file opened from another app, and keeps it', async () => {
    server();
    let ready: (value: { status: number; body: string }) => void = () => undefined;
    transfers().upload.mockImplementationOnce(() => new Promise((resolve) => (ready = resolve)));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('tab', { name: 'سجل وتاريخ الإحالات' }));
    await act(() => useIncomingFile.setState({ uri: 'content://downloads/document/7' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'استخدام الملف' }));
    await act(async () => ready(uploadReply(200, { sheets })));
    expect(await screen.findByText('[2] اللوحة')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'الفرز والإحالة' })).toBeSelected();
  });

  it('does not take an incoming file while another file is being read', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///picked/r.xlsx', name: 'r.xlsx', size: 100 });
    let ready: (value: { status: number; body: string }) => void = () => undefined;
    transfers().upload.mockImplementationOnce(() => new Promise((resolve) => (ready = resolve)));
    await renderPanel();
    await fireEvent.press(await screen.findByRole('button', { name: 'اضغط لرفع ملف الإحالة' }));
    await act(() => useIncomingFile.setState({ uri: 'content://downloads/document/7' }));
    expect(screen.getByText('فُتح ملف إحالة من تطبيق آخر.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'استخدام الملف' })).toBeNull();
    await act(async () => ready(uploadReply(200, { sheets })));
    expect(await screen.findByRole('button', { name: 'استخدام الملف' })).toBeOnTheScreen();
  });

  it('sorts the active check file', async () => {
    const fetchMock = server({ 'POST /referral-jobs/from-check-file': () => ok('j3') });
    await renderPanel();
    expect(await screen.findByText('فرز على ملف التشييك (المجمع ديسمبر.xlsx)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'فرز على ملف التشييك' }));
    await waitFor(() => expect(useSortingStore.getState().watchingJobId).toBe('j3'));
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/referral-jobs/from-check-file'))).toBe(true);
  });

  it('shows the server refusal', async () => {
    server({ 'POST /referral-jobs/paste': () => fail(403, 'ليس لديك صلاحية الفرز على أي ملف بيانات.') });
    await renderPanel();
    await fireEvent.changeText(await screen.findByLabelText('اللوحات'), 'ابج1234');
    await fireEvent.press(screen.getByRole('button', { name: 'بدء فرز جديد' }));
    expect(await screen.findByText('ليس لديك صلاحية الفرز على أي ملف بيانات.')).toBeOnTheScreen();
  });
});

describe('the check-file sort', () => {
  it('says so without an active file, and starts nothing', async () => {
    const fetchMock = server({ 'GET /check-files': () => ok([]) });
    await renderPanel();
    expect(await screen.findByText('فرز على ملف التشييك (لا يوجد ملف مرفوع)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'فرز على ملف التشييك' }));
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/from-check-file'))).toBe(false);
  });
});

describe('the latest job', () => {
  it('announces the end of the job started here, copies the matched plates, and hides', async () => {
    jest.useFakeTimers();
    let status = 'Processing';
    server({
      'GET /referral-jobs': () =>
        ok({ items: [job({ status, matchedPlatesCount: status === 'Completed' ? 2 : 0, unmatchedPlatesCount: 118 })], totalCount: 1, page: 1, pageSize: 1 }),
      'GET /referral-jobs/j1/results': () =>
        ok({
          selectedHistoricalColumns: [],
          selectedReferralColumns: [],
          groups: [{ dataFileId: 'f', dataFileName: 'x', sortOrder: 1, rows: [
            { normalizedPlate: 'ابج1234', rawPlate: 'ابج1234', dataColumns: {}, referralColumns: {} },
            { normalizedPlate: 'سصع99', rawPlate: 'سصع99', dataColumns: {}, referralColumns: {} },
          ] }],
        }),
    });
    useSortingStore.getState().watch('j1');
    await renderPanel();
    expect(await screen.findByText('جارٍ فرز 120 لوحة…')).toBeOnTheScreen();

    status = 'Completed';
    await act(() => jest.advanceTimersByTimeAsync(2_100));
    expect(await screen.findByText('اكتملت معالجة مهمة الفرز بنجاح! تم العثور على 2 لوحة مطابقة من أصل 120')).toBeOnTheScreen();
    expect(useSortingStore.getState().watchingJobId).toBeNull();
    jest.useRealTimers();

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ النتائج' }));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith('### x\n\nابج1234\n────────────\nسصع99'));

    await fireEvent.press(screen.getByRole('button', { name: 'مسح واجهة الفرز' }));
    expect(screen.queryByLabelText('أحدث نتائج فرز')).toBeNull();
  });

  it('shows nothing before the first job', async () => {
    server();
    await renderPanel();
    await waitFor(() => expect(screen.queryByLabelText('أحدث نتائج فرز')).toBeNull());
  });
});
