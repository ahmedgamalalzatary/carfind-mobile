import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { Linking } from 'react-native';

import { JobsHistory } from '@/features/sorting/JobsHistory';

import { ok, requestOf, routeFetch, transfers } from '../../../utils/api';
import { checkFile, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('@/features/files/pick', () => ({
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));

const job = (overrides: Record<string, unknown> = {}) => ({
  id: 'j1',
  filterType: 'New',
  sourceType: 'FileUpload',
  status: 'Completed',
  totalReferralPlates: 120,
  skippedPlatesCount: 5,
  matchedPlatesCount: 3,
  unmatchedPlatesCount: 112,
  createdAt: '2026-12-05T10:00:00',
  ...overrides,
});

const ALL_COLUMNS = ['VehicleType', 'Notes', 'Location', 'Street', 'District', 'RecordedAt', 'RecorderName'];

const resultRow = (id: number, plate: string, overrides: Record<string, unknown> = {}) => ({
  matchResultId: id,
  historicalPlateId: 100 + id,
  normalizedPlate: plate,
  rawPlate: plate,
  colorIndex: null,
  dataColumns: {
    VehicleType: 'كامري',
    Notes: null,
    Location: '24.71, 46.67',
    Street: 'التحلية',
    District: 'السليمانية',
    RecordedAt: '2026-11-01 10:00:00',
    RecorderName: 'خالد',
  },
  referralColumns: { اللون: 'أبيض' },
  ...overrides,
});

const results = (columns = ALL_COLUMNS) =>
  ok({
    selectedHistoricalColumns: columns,
    selectedReferralColumns: ['اللون'],
    groups: [
      { dataFileId: 'f1', dataFileName: 'الملز.xlsx', sortOrder: 1, rows: [resultRow(1, 'ابج1234', { colorIndex: 0 }), resultRow(2, 'سصع99')] },
      { dataFileId: 'f2', dataFileName: 'العليا.xlsx', sortOrder: 2, rows: [resultRow(3, 'ابج1234', { colorIndex: 0 })] },
    ],
  });

beforeEach(async () => {
  await signedInAs('User');
});

describe('JobsHistory', () => {
  it('lists the jobs with the stats strip, and deletes all after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs': () => ok({ items: [job(), job({ id: 'j2', status: 'Processing', sourceType: 'DirectPaste', totalReferralPlates: 30 })], totalCount: 2, page: 1, pageSize: 20 }),
      'DELETE /referral-jobs': () => ok(2),
    });
    await renderSignedIn(<JobsHistory />);
    expect(await screen.findByLabelText('اللوحات: 150')).toBeOnTheScreen();
    expect(screen.getByLabelText('المطابقات: 6')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('مستبعدة: 5')[0]).toBeOnTheScreen();
    // Only the finished job has reports.
    expect(screen.getAllByRole('button', { name: 'تنزيل النتائج' })).toHaveLength(1);

    await fireEvent.press(screen.getByRole('button', { name: 'مسح السجل' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تأكيد الحذف' }));
    expect(await screen.findByText('تم حذف 2 عملية.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/referral-jobs') && init.method === 'DELETE')).toBe(true);
  });

  it('exports several jobs in one combined Excel', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs': () => ok({ items: [job(), job({ id: 'j2' })], totalCount: 2, page: 1, pageSize: 20 }),
      'POST /referral-jobs/export-combined': () => new Response(new Uint8Array([1, 2]), { status: 200 }),
    });
    await renderSignedIn(<JobsHistory />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تحديد متعدد' }));
    const boxes = screen.getAllByRole('checkbox');
    await fireEvent.press(boxes[0]!);
    await fireEvent.press(boxes[1]!);
    await fireEvent.press(screen.getByRole('button', { name: 'تنزيل الإكسل المجمّع' }));
    expect(await screen.findByRole('button', { name: 'حفظ على الهاتف' })).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('export-combined'));
    expect(requestOf(fetchMock, call).body).toEqual({ referralJobIds: ['j1', 'j2'] });
    expect(transfers().writeFile).toHaveBeenCalled();
  });

  it('shares a job on WhatsApp', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    routeFetch({
      'GET /referral-jobs': () => ok({ items: [job()], totalCount: 1, page: 1, pageSize: 20 }),
      'GET /referral-jobs/j1/share/whatsapp': () => ok({ shareUrl: 'https://wa.me/?text=x', messagePreview: 'x' }),
    });
    await renderSignedIn(<JobsHistory />);
    await fireEvent.press(await screen.findByRole('button', { name: 'مشاركة النتائج' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إرسال الأعداد على واتساب' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://wa.me/?text=x'));
  });
});

/** The history with one finished job, its card opened. */
async function openCard(routes: Parameters<typeof routeFetch>[0]) {
  const fetchMock = routeFetch({ 'GET /referral-jobs': () => ok({ items: [job()], totalCount: 1, page: 1, pageSize: 20 }), ...routes });
  await renderSignedIn(<JobsHistory />);
  await fireEvent.press(await screen.findByRole('button', { name: /^نتائج عملية/ }));
  return fetchMock;
}

describe('the results of a sort', () => {
  it('shows the matched rows per data file, hides columns, folds a file, and copies a row', async () => {
    await openCard({ 'GET /referral-jobs/j1/results': () => results() });
    expect(await screen.findByText('3 سجل في 2 ملف')).toBeOnTheScreen();
    expect(screen.getByLabelText('لوحات مفرزة: 2')).toBeOnTheScreen();
    expect(screen.getByText('الملز.xlsx')).toBeOnTheScreen();
    expect(screen.getByText('العليا.xlsx')).toBeOnTheScreen();
    expect(screen.getAllByText('أبيض').length).toBe(3);

    await fireEvent.press(screen.getByRole('button', { name: 'الأعمدة' }));
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'عمود اللون' }));
    expect(screen.queryByText('أبيض')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'تم' }));

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ س ص ع 99' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('سصع99 \\ التحلية \\ السليمانية \\ 24.71, 46.67 \\ 2026-11-01 10:00:00 \\ خالد \\ كامري \\ أبيض');

    await fireEvent.press(screen.getByRole('button', { name: /^ملف الملز/ }));
    expect(screen.queryByRole('button', { name: 'نسخ س ص ع 99' })).toBeNull();
  });

  it('edits the historical record, sending every field', async () => {
    const fetchMock = await openCard({
      'GET /referral-jobs/j1/results': () => results(),
      'PATCH /HistoricalPlates/102': () => ok({ historicalPlateId: 102, normalizedPlate: 'سصع99', syncedMatchResultsCount: 2 }),
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'تعديل س ص ع 99' }));
    await fireEvent.changeText(screen.getByLabelText('ملاحظات'), 'أمام البنك');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ التعديلات' }));
    expect(await screen.findByText('تم حفظ السجل وتحديث 2 نتيجة فرز.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([, init]) => init.method === 'PATCH');
    expect(requestOf(fetchMock, call).body).toEqual({
      rawPlate: 'سصع99',
      vehicleType: 'كامري',
      district: 'السليمانية',
      street: 'التحلية',
      location: '24.71, 46.67',
      recordedAt: '2026-11-01 10:00:00',
      notes: 'أمام البنك',
      recorderName: 'خالد',
    });
  });

  it('does not offer the edit when the job hides some data columns', async () => {
    await openCard({ 'GET /referral-jobs/j1/results': () => results(['VehicleType', 'District']) });
    await fireEvent.press(await screen.findByRole('button', { name: 'خيارات س ص ع 99' }));
    expect(await screen.findByText('تعديل السجل متاح حين يعرض الفرز كل أعمدة البيانات.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^تعديل/ })).toBeNull();
  });

  it('deletes a record from its data file after confirming', async () => {
    const fetchMock = await openCard({
      'GET /referral-jobs/j1/results': () => results(),
      'DELETE /referral-jobs/j1/results/2': () => ok({ deletedFromDataFile: true }),
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'خيارات س ص ع 99' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'مسح من الداتا نهائياً' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حذف نهائي' }));
    expect(await screen.findByText('حُذف السجل من ملف البيانات.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url, init]) => url.includes('/results/2') && init.method === 'DELETE');
    expect(requestOf(fetchMock, call).query.get('deleteFromDataFile')).toBe('true');
  });

  it('appends all plates to the check file under a suggested bank', async () => {
    const fetchMock = await openCard({
      'GET /referral-jobs/j1/results': () => results(),
      'GET /check-files': () => ok([checkFile()]),
      'GET /check-files/banks': () => ok([{ name: 'الراجحي', plateCount: 900 }]),
      'POST /referral-jobs/j1/append-All-to-check-file': () => ok({ appendedCount: 110, skippedAlreadyInCheckFileCount: 10 }),
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'إلحاق بملف التشييك' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'الراجحي' }));
    await fireEvent.press(screen.getByRole('button', { name: 'تأكيد الإلحاق' }));
    expect(await screen.findByText('أُضيفت 110 لوحة إلى ملف التشييك، وتُركت 10 موجودة فيه مسبقاً.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('append-All'));
    expect(requestOf(fetchMock, call).body).toEqual({ bankName: 'الراجحي' });
  });

  it('shows the unmatched plates, searchable', async () => {
    await openCard({
      'GET /referral-jobs/j1/results': () => results(),
      'GET /referral-jobs/j1/unmatched': () =>
        ok({
          items: [
            { referralPlateId: 1, rawPlate: 'د ر س 7', normalizedPlate: 'درس7' },
            { referralPlateId: 2, rawPlate: 'ه و ي 88', normalizedPlate: 'هوي88' },
          ],
          totalCount: 2,
          page: 1,
          pageSize: 50,
        }),
    });
    await fireEvent.press(screen.getByRole('tab', { name: 'غير المطابقة (112)' }));
    expect(await screen.findByText('د ر س 7')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('بحث باللوحة'), 'هوي');
    await waitFor(() => expect(screen.queryByText('د ر س 7')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'نسخ ه و ي 88' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ه و ي 88');
  });
});
