import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { DataFilesScreen } from '@/features/files/DataFilesScreen';
import { pickSpreadsheet, stageForUpload } from '@/features/files/pick';
import { DUPLICATE_NAME_MESSAGE } from '@/features/files/UploadSheet';

import { ok, requestOf, routeFetch, transfers, uploadReply } from '../../../utils/api';
import { dataFile, dataFilesReply, permissionsReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn, settleQueries } from '../../../utils/render';

jest.mock('@/features/files/pick', () => ({
  pickSpreadsheet: jest.fn(),
  stageForUpload: jest.fn(async (_file: unknown, name: string) => `file:///cache/uploads/${encodeURIComponent(name)}`),
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));

const picked = { uri: 'file:///picked/حي الملز.xlsx', name: 'حي الملز.xlsx', size: 2048 };

function server(opts: { items?: unknown[]; header?: Record<string, unknown>; permissions?: Record<string, unknown>; extra?: Record<string, () => Response> } = {}) {
  return routeFetch({
    'GET /data-files': () => ok(dataFilesReply(opts.items ?? [dataFile()], opts.header)),
    'GET /Auth/me/permissions': () => ok(permissionsReply({ canUploadDataFiles: true, ...opts.permissions })),
    ...opts.extra,
  });
}

beforeEach(() => signedInAs('User'));


afterEach(settleQueries);
describe('DataFilesScreen', () => {
  it('shows the group, totals and capacity', async () => {
    server();
    await renderSignedIn(<DataFilesScreen />);
    expect(await screen.findByText('فريق الشمال')).toBeOnTheScreen();
    expect(screen.getByText('1 ملف • 2,500 لوحة')).toBeOnTheScreen();
    expect(screen.getByText('استهلاك السعة: 2,500 / 10,000 صف')).toBeOnTheScreen();
    expect(screen.getByText('مرفوع بواسطتك')).toBeOnTheScreen();
  });

  it('warns when little capacity is left, and blocks upload when full', async () => {
    server({ header: { groupTotalRows: 10000, remainingRows: 0 } });
    await renderSignedIn(<DataFilesScreen />);
    expect(await screen.findByText(/امتلأت السعة/)).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByRole('button', { name: 'رفع ملف بيانات' })).toBeDisabled());
  });

  it("marks others' files read-only and files the admin blocked for sorting", async () => {
    server({
      items: [dataFile({ id: 'f9', ownerName: 'سارة' })],
      permissions: { canUploadDataFiles: false, sortableDataFileIds: ['f2'] },
    });
    await renderSignedIn(<DataFilesScreen />);
    expect(await screen.findByText('رفعه سارة')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText('للقراءة فقط')).toBeOnTheScreen());
    expect(screen.getByText('غير مسموح لك بالفرز عليه')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'حذف' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'رفع ملف بيانات' })).toBeNull();
  });

  it('uploads with a password, then reports the finished import', async () => {
    server({ extra: { 'GET /data-files/new-id/import-status': () => ok({ id: 'new-id', status: 'Completed', rowCount: 340, importError: null }) } });
    jest.mocked(pickSpreadsheet).mockResolvedValue(picked);
    transfers().upload.mockResolvedValue(uploadReply(201, 'new-id'));
    await renderSignedIn(<DataFilesScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'رفع ملف بيانات' }));
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف' }));
    expect(await screen.findByLabelText('اسم الملف')).toHaveDisplayValue('حي الملز.xlsx');
    await fireEvent.changeText(screen.getByLabelText('كلمة مرور الملف (إن كان محمياً)'), 'sec');
    await fireEvent.press(screen.getByRole('button', { name: 'رفع' }));

    expect(await screen.findByText('تم اعتماد ملف البيانات بنجاح (340 لوحة)')).toBeOnTheScreen();
    expect(transfers().upload.mock.calls[0]![0]).toMatchObject({
      url: 'https://api.test/api/data-files',
      fileUri: `file:///cache/uploads/${encodeURIComponent('حي الملز.xlsx')}`,
      fields: { Password: 'sec' },
    });
  });

  it('asks for a new name when the name is taken, and uploads again under it', async () => {
    server({ extra: { 'GET /data-files/new-id/import-status': () => ok({ id: 'new-id', status: 'Processing', rowCount: 0, importError: null }) } });
    jest.mocked(pickSpreadsheet).mockResolvedValue(picked);
    transfers().upload
      .mockResolvedValueOnce(uploadReply(409, null, 'الملف ده موجود بالفعل.'))
      .mockResolvedValueOnce(uploadReply(201, 'new-id'));
    await renderSignedIn(<DataFilesScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'رفع ملف بيانات' }));
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'رفع' }));

    expect(await screen.findByText(DUPLICATE_NAME_MESSAGE)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('اسم الملف'), 'حي الملز ديسمبر');
    await fireEvent.press(screen.getByRole('button', { name: 'تغيير اسم الملف وإعادة الرفع' }));

    await waitFor(() => expect(stageForUpload).toHaveBeenLastCalledWith(picked, 'حي الملز ديسمبر.xlsx'));
    expect(await screen.findByText(/جارٍ استيراد «حي الملز ديسمبر.xlsx»/)).toBeOnTheScreen();
  });

  it('refuses a file that is not a spreadsheet before uploading', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///a.pdf', name: 'a.pdf', size: 10 });
    await renderSignedIn(<DataFilesScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'رفع ملف بيانات' }));
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف' }));
    expect(await screen.findByText('اختر ملف Excel أو CSV.')).toBeOnTheScreen();
    expect(transfers().upload).not.toHaveBeenCalled();
  });

  it('switches a file in or out of sorting', async () => {
    const fetchMock = server({ extra: { 'PATCH /data-files/f1/toggle-active': () => ok(true) } });
    await renderSignedIn(<DataFilesScreen />);
    await fireEvent(await screen.findByLabelText('يدخل في الفرز: حي الملز.xlsx'), 'valueChange', false);
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/data-files/f1/toggle-active') && init.method === 'PATCH')).toBe(true));
  });

  it('moves a file down in the sort order', async () => {
    const fetchMock = server({
      items: [dataFile({ id: 'a', fileName: 'أ.xlsx', sortOrder: 1 }), dataFile({ id: 'b', fileName: 'ب.xlsx', sortOrder: 2 })],
      extra: { 'PATCH /data-files/reorder': () => ok(true) },
    });
    await renderSignedIn(<DataFilesScreen />);
    const first = await screen.findByLabelText('ملف أ.xlsx');
    await waitFor(() => expect(within(first).getByRole('button', { name: 'أسفل' })).toBeEnabled());
    await fireEvent.press(within(first).getByRole('button', { name: 'أسفل' }));
    await waitFor(() => {
      const call = fetchMock.mock.calls.findIndex(([url]) => url.endsWith('/data-files/reorder'));
      expect(call).toBeGreaterThanOrEqual(0);
      expect(requestOf(fetchMock, call).body).toEqual({ items: [{ id: 'b', sortOrder: 1 }, { id: 'a', sortOrder: 2 }] });
    });
  });

  it('deletes only after confirming', async () => {
    const fetchMock = server({ extra: { 'DELETE /data-files/f1': () => ok(true, 'جاري حذف الملف') } });
    await renderSignedIn(<DataFilesScreen />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'حذف' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: 'حذف' }));
    expect(await screen.findByText('حذف ملف البيانات؟')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'حذف' }).at(-1)!);
    expect(await screen.findByText('جارٍ حذف الملف وبياناته.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/data-files/f1') && init.method === 'DELETE')).toBe(true);
  });

  it('appends rows to an own file and reports how many were added', async () => {
    server({ extra: { 'GET /data-files/f1/import-status': () => ok({ id: 'f1', status: 'Completed', rowCount: 1260, importError: null }) } });
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///p/more.xlsx', name: 'more.xlsx', size: 900 });
    transfers().upload.mockResolvedValue(uploadReply(200, true, 'جاري إلحاق البيانات في الخلفية.'));
    await renderSignedIn(<DataFilesScreen />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'إضافة صفوف' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: 'إضافة صفوف' }));
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إضافة' }));

    expect(await screen.findByText('تمت إضافة 60 لوحة إلى «حي الملز.xlsx».')).toBeOnTheScreen();
    expect(transfers().upload.mock.calls[0]![0]).toMatchObject({ url: 'https://api.test/api/data-files/f1/append' });
  });
});
