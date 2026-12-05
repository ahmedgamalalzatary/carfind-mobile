import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { JobsHistory } from '@/features/sorting/JobsHistory';
import { SortingResultsScreen } from '@/features/sorting/SortingResultsScreen';

import { ok, requestOf, routeFetch, transfers } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: jest.fn(() => ({ id: 'j1' })) }));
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
  it('lists the jobs with the stats strip, opens results, and deletes all after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs': () => ok({ items: [job(), job({ id: 'j2', status: 'Processing', sourceType: 'DirectPaste', totalReferralPlates: 30 })], totalCount: 2, page: 1, pageSize: 20 }),
      'DELETE /referral-jobs': () => ok(2),
    });
    await renderSignedIn(<JobsHistory />);
    expect(await screen.findByText('150')).toBeOnTheScreen();
    expect(screen.getByText('120 لوحة • 3 مطابقة • 112 غير مطابقة • 5 مستبعدة')).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'النتائج' });
    expect(buttons[1]).toBeDisabled();
    await fireEvent.press(buttons[0]!);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/sorting-results', params: { id: 'j1' } });

    await fireEvent.press(screen.getByRole('button', { name: 'حذف الكل' }));
    await fireEvent.press((await screen.findAllByRole('button', { name: 'حذف الكل' })).at(-1)!);
    expect(await screen.findByText('تم حذف 2 عملية.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/referral-jobs') && init.method === 'DELETE')).toBe(true);
  });

  it('exports several jobs in one combined Excel', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs': () => ok({ items: [job(), job({ id: 'j2' })], totalCount: 2, page: 1, pageSize: 20 }),
      'POST /referral-jobs/export-combined': () => new Response(new Uint8Array([1, 2]), { status: 200 }),
    });
    await renderSignedIn(<JobsHistory />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تحديد عمليات' }));
    const boxes = screen.getAllByRole('checkbox');
    await fireEvent.press(boxes[0]!);
    await fireEvent.press(boxes[1]!);
    await fireEvent.press(screen.getByRole('button', { name: 'Excel مجمّع (2)' }));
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
    await fireEvent.press(await screen.findByRole('button', { name: 'واتساب' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://wa.me/?text=x'));
  });
});

describe('SortingResultsScreen', () => {
  it('shows the matched rows per data file, hides columns, switches to the list, and copies', async () => {
    routeFetch({ 'GET /referral-jobs/j1/results': () => results() });
    await renderSignedIn(<SortingResultsScreen />);
    expect(await screen.findByText('3 نتيجة مطابقة')).toBeOnTheScreen();
    expect(screen.getByText('ملف: الملز.xlsx')).toBeOnTheScreen();
    expect(screen.getByText('ملف: العليا.xlsx')).toBeOnTheScreen();
    expect(screen.getAllByText('أبيض').length).toBe(3);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'عمود اللون' }));
    expect(screen.queryByText('أبيض')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ كل اللوحات' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ا ب ج 1234\nس ص ع 99');

    await fireEvent.press(screen.getByRole('tab', { name: 'قائمة' }));
    expect(screen.getAllByText('اللون: أبيض').length).toBe(3);
  });

  it('edits the historical record, sending every field', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs/j1/results': () => results(),
      'PATCH /HistoricalPlates/102': () => ok({ historicalPlateId: 102, normalizedPlate: 'سصع99', syncedMatchResultsCount: 2 }),
    });
    await renderSignedIn(<SortingResultsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'صف س ص ع 99' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تعديل السجل' }));
    await fireEvent.changeText(screen.getByLabelText('ملاحظات'), 'أمام البنك');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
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
    routeFetch({ 'GET /referral-jobs/j1/results': () => results(['VehicleType', 'District']) });
    await renderSignedIn(<SortingResultsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'صف س ص ع 99' }));
    expect(await screen.findByText('تعديل السجل متاح حين يعرض الفرز كل أعمدة البيانات.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'تعديل السجل' })).toBeNull();
  });

  it('deletes a record from its data file after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs/j1/results': () => results(),
      'DELETE /referral-jobs/j1/results/2': () => ok({ deletedFromDataFile: true }),
    });
    await renderSignedIn(<SortingResultsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'صف س ص ع 99' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حذف من ملف البيانات نهائياً' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حذف نهائي' }));
    expect(await screen.findByText('حُذف السجل من ملف البيانات.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url, init]) => url.includes('/results/2') && init.method === 'DELETE');
    expect(requestOf(fetchMock, call).query.get('deleteFromDataFile')).toBe('true');
  });

  it('appends all plates to the check file under a suggested bank', async () => {
    const fetchMock = routeFetch({
      'GET /referral-jobs/j1/results': () => results(),
      'GET /check-files/banks': () => ok([{ name: 'الراجحي', plateCount: 900 }]),
      'POST /referral-jobs/j1/append-All-to-check-file': () => ok({ appendedCount: 110, skippedAlreadyInCheckFileCount: 10 }),
    });
    await renderSignedIn(<SortingResultsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'إضافة الكل لملف التشييك' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'الراجحي' }));
    await fireEvent.press(screen.getByRole('button', { name: 'إضافة' }));
    expect(await screen.findByText('أُضيفت 110 لوحة إلى ملف التشييك، وتُركت 10 موجودة فيه مسبقاً.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('append-All'));
    expect(requestOf(fetchMock, call).body).toEqual({ bankName: 'الراجحي' });
  });

  it('shows the unmatched plates, searchable', async () => {
    routeFetch({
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
    await renderSignedIn(<SortingResultsScreen />);
    await fireEvent.press(screen.getByRole('tab', { name: 'غير المطابقة' }));
    expect(await screen.findByText('2 لوحة غير مطابقة')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('بحث باللوحة'), 'هوي');
    await waitFor(() => expect(screen.queryByLabelText('لوحة د ر س 7')).toBeNull());
    expect(within(screen.getByLabelText('لوحة ه و ي 88')).getByRole('button', { name: 'نسخ' })).toBeOnTheScreen();
  });
});
