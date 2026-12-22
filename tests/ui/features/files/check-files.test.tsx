import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import { CheckFilesScreen } from '@/features/files/CheckFilesScreen';
import { pickSpreadsheet } from '@/features/files/pick';

import { ok, routeFetch, transfers, uploadReply } from '../../../utils/api';
import { checkFile, permissionsReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('@/features/files/pick', () => ({
  pickSpreadsheet: jest.fn(),
  stageForUpload: jest.fn(async (_file: unknown, name: string) => `file:///cache/uploads/${name}`),
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));

const files = [
  checkFile(),
  checkFile({ id: 'c2', fileName: 'بنك الراجحي.xlsx', totalPlates: 900, isActive: false, uploaderName: 'أحمد' }),
];

function server(opts: { list?: unknown[]; permissions?: Record<string, unknown>; extra?: Record<string, () => Response> } = {}) {
  return routeFetch({
    'GET /check-files': () => ok(opts.list ?? files),
    'GET /Auth/me/permissions': () => ok(permissionsReply(opts.permissions)),
    ...opts.extra,
  });
}

describe('CheckFilesScreen for a field user', () => {
  beforeEach(() => signedInAs('User'));

  it('names the active reference and lists the files', async () => {
    server();
    await renderSignedIn(<CheckFilesScreen />);
    expect(await screen.findByLabelText('المرجع النشط: معتمد')).toBeOnTheScreen();
    expect(screen.getByLabelText('لوحات المطابقة: 5,000')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'المرجع النشط: المجمع ديسمبر.xlsx' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'تفاصيل بنك الراجحي.xlsx' }));
    expect(screen.getByText('ملف غير نشط')).toBeOnTheScreen();
    expect(screen.getByText('أحمد')).toBeOnTheScreen();
  });

  it('warns when no file is active', async () => {
    server({ list: [checkFile({ isActive: false })] });
    await renderSignedIn(<CheckFilesScreen />);
    expect(await screen.findByText(/لا يوجد ملف تشييك نشط/)).toBeOnTheScreen();
  });

  it('filters by state', async () => {
    server();
    await renderSignedIn(<CheckFilesScreen />);
    await screen.findByText('بنك الراجحي.xlsx');
    await fireEvent.press(screen.getByRole('tab', { name: 'المعطّل (1)' }));
    expect(screen.queryByLabelText('ملف تشييك المجمع ديسمبر.xlsx')).toBeNull();
    expect(screen.getByLabelText('ملف تشييك بنك الراجحي.xlsx')).toBeOnTheScreen();
  });

  it('offers no upload, download or delete without the permission', async () => {
    server({ permissions: { canManageCheckFiles: false } });
    await renderSignedIn(<CheckFilesScreen />);
    await screen.findByText('بنك الراجحي.xlsx');
    expect(screen.queryByRole('button', { name: 'رفع ملف تشييك' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'حذف' })).toBeNull();
    expect(screen.getByRole('button', { name: 'تعيين كمرجع نشط' })).toBeOnTheScreen();
  });

  it('sets a file as the active reference', async () => {
    const fetchMock = server({ extra: { 'PATCH /check-files/c2/toggle-active': () => ok(true) } });
    await renderSignedIn(<CheckFilesScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تعيين كمرجع نشط' }));
    expect(await screen.findByText('أصبح «بنك الراجحي.xlsx» المرجع النشط.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/check-files/c2/toggle-active') && init.method === 'PATCH')).toBe(true);
  });

  it('asks before turning the active reference off', async () => {
    const fetchMock = server({ extra: { 'PATCH /check-files/c1/toggle-active': () => ok(true) } });
    await renderSignedIn(<CheckFilesScreen />);
    await fireEvent(await screen.findByRole('switch', { name: 'المرجع النشط: المجمع ديسمبر.xlsx' }), 'valueChange', false);
    expect(await screen.findByText('إيقاف المرجع النشط؟')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إلغاء' }));
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/toggle-active'))).toBe(false);
  });
});

describe('CheckFilesScreen for an admin', () => {
  beforeEach(() => signedInAs('Admin'));

  it('uploads a new reference', async () => {
    server();
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///p/ديسمبر.csv', name: 'ديسمبر.csv', size: 500 });
    transfers().upload.mockResolvedValue(uploadReply(201, checkFile({ id: 'c3', fileName: 'ديسمبر.csv', totalPlates: 77 })));
    await renderSignedIn(<CheckFilesScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'رفع ملف تشييك' }));
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'رفع واعتماد ملف التشييك' }));
    expect(await screen.findByText('تم رفع «ديسمبر.csv» (77 لوحة) وأصبح المرجع النشط.')).toBeOnTheScreen();
  });

  it('replaces one bank and shows what changed', async () => {
    server({ extra: { 'GET /check-files/banks': () => ok([{ name: 'الراجحي', plateCount: 900 }]) } });
    jest.mocked(pickSpreadsheet).mockResolvedValue({ uri: 'file:///p/r.xlsx', name: 'r.xlsx', size: 500 });
    transfers().upload.mockResolvedValue(
      uploadReply(200, {
        bankName: 'الراجحي',
        deletedCount: 900,
        insertedCount: 950,
        skippedDuplicateCount: 3,
        plateColumn: 'اللوحة',
        vehicleTypeColumn: 'النوع',
        chassisColumn: null,
      }),
    );
    await renderSignedIn(<CheckFilesScreen />);

    // Only the active reference offers it.
    await fireEvent.press(await screen.findByRole('button', { name: 'تحديث بنك' }));
    await screen.findByRole('button', { name: 'الراجحي (900)' });
    await fireEvent.changeText(screen.getByLabelText('اسم البنك'), 'الرياض');
    expect(screen.getByText(/ستُضاف لوحاته كبنك جديد/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'الراجحي (900)' }));
    expect(screen.getByText('ستُحذف لوحات «الراجحي» الحالية (900).')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار ملف لوحات البنك' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'بدء تحديث واستبدال اللوحات' }));

    expect(await screen.findByText('تم تحديث لوحات البنك')).toBeOnTheScreen();
    expect(screen.getByLabelText('لوحات مضافة: 950')).toBeOnTheScreen();
    expect(screen.getByText('غير موجود')).toBeOnTheScreen();
    expect(transfers().upload.mock.calls[0]![0]).toMatchObject({ fields: { BankName: 'الراجحي' } });
  });

  it('downloads a file and shares it', async () => {
    server();
    transfers().download.mockResolvedValue('file:///cache/downloads/1/المجمع ديسمبر.xlsx');
    await renderSignedIn(<CheckFilesScreen />);
    const card = await screen.findByLabelText('ملف تشييك المجمع ديسمبر.xlsx');
    await fireEvent.press(within(card).getByRole('button', { name: 'تنزيل' }));
    await screen.findByRole('button', { name: 'حفظ على الهاتف' });
    await fireEvent.press(screen.getAllByRole('button', { name: 'مشاركة' }).at(-1)!);
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/downloads/1/المجمع ديسمبر.xlsx', expect.anything()));
    expect(transfers().download.mock.calls[0]![0]).toMatchObject({
      url: 'https://api.test/api/check-files/c1/export',
      // A named file with the date, never a bare folder (Android would call it "export").
      destination: expect.stringMatching(/^file:\/\/\/cache\/downloads\/1\/المجمع ديسمبر \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.xlsx$/),
    });
  });

  it('keeps the file ready when sharing fails, so the user can save it instead', async () => {
    server();
    transfers().download.mockResolvedValue('file:///cache/downloads/1/a.xlsx');
    jest.mocked(Sharing.shareAsync).mockRejectedValueOnce(new Error('no share'));
    await renderSignedIn(<CheckFilesScreen />);
    const card = await screen.findByLabelText('ملف تشييك المجمع ديسمبر.xlsx');
    await fireEvent.press(within(card).getByRole('button', { name: 'تنزيل' }));
    await screen.findByRole('button', { name: 'حفظ على الهاتف' });
    await fireEvent.press(screen.getAllByRole('button', { name: 'مشاركة' }).at(-1)!);
    expect(await screen.findByText('تعذّرت مشاركة الملف. جرّب الحفظ على الهاتف.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'حفظ على الهاتف' })).toBeOnTheScreen();
  });
});
