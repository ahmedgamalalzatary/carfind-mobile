import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';

import { api } from '@/api';
import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { RecordingUploads } from '@/features/recording/pending';
import { RecordingPanel } from '@/features/recording/RecordingPanel';
import { RecordingPlatesScreen } from '@/features/recording/RecordingPlatesScreen';
import { MATCHED_TITLE, UploadResults } from '@/features/recording/UploadResults';
import { alerts } from '@/lib/alerts';

import { ok, requestOf, routeFetch } from '../../../utils/api';
import { dataFile, dataFilesReply, permissionsReply, signedInAs } from '../../../utils/auth';
import { recorderDeps } from '../../../utils/recording';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({ id: 'r1', name: 'التحلية' })),
}));
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn() } }));
jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(async () => true),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));

const summary = (overrides: Record<string, unknown> = {}) => ({
  id: 'r1',
  displayName: 'التحلية',
  status: 'Completed',
  durationSeconds: 125,
  totalGpsPoints: 40,
  totalPlates: 10,
  matchedCount: 2,
  unmatchedCount: 8,
  isRecord: true,
  startedAt: '2026-12-05T08:00:00',
  ...overrides,
});

const plate = (id: number, isMatched = false) => ({
  id,
  normalizedPlate: isMatched ? 'سصع99' : 'ابج1234',
  notes: null,
  vehicleType: 'كامري',
  street: isMatched ? 'العليا' : 'التحلية',
  district: 'السليمانية',
  recordedAt: '2026-12-05T08:01:00',
  locationLink: 'https://maps.google.com/?q=24.7,46.7',
  recorderName: 'خالد',
  isMatched,
  bankName: isMatched ? 'الراجحي' : null,
  vehicleTypeInCheckFile: isMatched ? 'كامري 2020' : null,
});

const paged = (items: unknown[]) => ok({ items, pageNumber: 1, pageSize: 50, totalCount: items.length, totalPages: 1 });

const list = [
  summary(),
  summary({ id: 'r2', displayName: 'طريق الملك', status: 'Processing', totalPlates: 0, matchedCount: 0, unmatchedCount: 0, durationSeconds: null }),
  summary({ id: 'r3', displayName: 'العليا', status: 'Failed' }),
  summary({ id: 'r4', displayName: 'تشييك يدوي', isRecord: false, totalPlates: 1 }),
];

const page = () => (
  <LocationGuardProvider>
    <RecordingPanel deps={recorderDeps()} />
  </LocationGuardProvider>
);

beforeEach(async () => {
  await signedInAs('User');
});

describe('the recordings on the recording page', () => {
  it('shows each recording with its status, counts and filters', async () => {
    routeFetch({ 'GET /recording-sessions': () => ok(list) });
    await renderSignedIn(page());
    expect(await screen.findByLabelText('تسجيل التحلية')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'الكل (3)' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'قيد الانتظار (1)' })).toBeOnTheScreen();
    const card = within(screen.getByLabelText('تسجيل التحلية'));
    expect(card.getByText('تم • 10')).toBeOnTheScreen();
    expect(card.getByText('2 مطلوبة')).toBeOnTheScreen();
    expect(card.getByText('المدة 02:05')).toBeOnTheScreen();
    expect(card.getByRole('button', { name: 'تشغيل الصوت' })).toBeOnTheScreen();
    // A typed plate has no audio: it is in the archive only.
    expect(screen.queryByLabelText('تسجيل تشييك يدوي')).toBeNull();

    await fireEvent.press(screen.getByRole('tab', { name: 'فشل (1)' }));
    expect(screen.getByLabelText('تسجيل العليا')).toBeOnTheScreen();
    expect(screen.queryByLabelText('تسجيل التحلية')).toBeNull();
  });

  it('blocks edits, deletes and re-transcription while transcribing', async () => {
    routeFetch({ 'GET /recording-sessions': () => ok(list) });
    await renderSignedIn(page());
    const card = within(await screen.findByLabelText('تسجيل طريق الملك'));
    expect(card.getByText('جارٍ التفريغ')).toBeOnTheScreen();
    expect(card.getByRole('button', { name: 'حذف' })).toBeDisabled();
    expect(card.getByRole('button', { name: 'إعادة التفريغ' })).toBeDisabled();
    expect(card.getByRole('button', { name: 'تعديل الحي والشارع' })).toBeDisabled();
  });

  it('re-transcribes after asking', async () => {
    const fetchMock = routeFetch({
      'GET /recording-sessions': () => ok(list),
      'POST /recording-sessions/r3/retry': () => ok(true),
    });
    await renderSignedIn(page());
    await fireEvent.press(within(await screen.findByLabelText('تسجيل العليا')).getByRole('button', { name: 'إعادة التفريغ' }));
    expect(await screen.findByText('إعادة تفريغ التسجيل')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'إعادة التفريغ' }).at(-1)!);
    expect(await screen.findByText('بدأت إعادة التفريغ.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url]) => url.includes('/r3/retry'))).toBe(true);
  });

  it('shows the details, with the failure reason', async () => {
    routeFetch({
      'GET /recording-sessions': () => ok(list),
      'GET /recording-sessions/r3': () =>
        ok({
          id: 'r3',
          displayName: 'العليا',
          district: 'الورود',
          street: 'العليا',
          excelSheetName: 'ManualCheck',
          trackingMode: 'Auto',
          trackingIntervalSeconds: 2,
          status: 'Failed',
          processingError: 'خدمة التفريغ لا تستجيب',
          totalGpsPoints: 40,
          totalPlates: 0,
          startedAt: '2026-12-05T08:00:00',
          endedAt: null,
          isRecord: true,
          recorderName: 'خالد',
        }),
    });
    await renderSignedIn(page());
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل العليا' }));
    expect(await screen.findByText('سبب الفشل: خدمة التفريغ لا تستجيب')).toBeOnTheScreen();
    expect(screen.getByText('تلقائي (كل 2 ث)')).toBeOnTheScreen();
    expect(screen.getByText('تسجيل صوتي')).toBeOnTheScreen();
  });

  it('edits the district and street', async () => {
    const fetchMock = routeFetch({
      'GET /recording-sessions': () => ok(list),
      'GET /recording-sessions/r1': () =>
        ok({ ...summary(), district: 'السليمانية', street: 'التحلية', excelSheetName: 'x', trackingMode: 'Auto', trackingIntervalSeconds: 2, processingError: null, endedAt: null, recorderName: 'خالد' }),
      'PATCH /recording-sessions/r1': () => ok(true),
    });
    await renderSignedIn(page());
    await fireEvent.press(within(await screen.findByLabelText('تسجيل التحلية')).getByRole('button', { name: 'تعديل الحي والشارع' }));
    await fireEvent.changeText(await screen.findByLabelText('الشارع'), 'التحلية الجديد');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ التعديل' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init.method === 'PATCH')).toBe(true));
    const call = fetchMock.mock.calls.findIndex(([, init]) => init.method === 'PATCH');
    expect(requestOf(fetchMock, call).body).toEqual({ district: 'السليمانية', street: 'التحلية الجديد' });
  });

  it('appends the wanted plates to a data file', async () => {
    const fetchMock = routeFetch({
      'GET /recording-sessions': () => ok(list),
      'GET /Auth/me/permissions': () => ok(permissionsReply({ canUploadDataFiles: true })),
      'GET /data-files': () => ok(dataFilesReply([dataFile({ id: 'f1', fileName: 'ميداني.xlsx', rowCount: 30 })])),
      'POST /recording-sessions/r1/append-to-data-file': () => ok({ appendedCount: 2 }),
    });
    await renderSignedIn(page());
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل التحلية' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إلحاق بملف بيانات' }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'المطلوبة فقط' }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'ميداني.xlsx (30)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'تأكيد الإلحاق' }));
    expect(await screen.findByText('أُضيفت 2 لوحة إلى ملف البيانات.')).toBeOnTheScreen();
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('append-to-data-file'));
    expect(requestOf(fetchMock, call).body).toEqual({ dataFileId: 'f1', appendMode: 'MatchedOnly' });
  });

  it('deletes after confirming, and deletes all', async () => {
    const fetchMock = routeFetch({
      'GET /recording-sessions': () => ok(list),
      'DELETE /recording-sessions/r1': () => ok(true),
      'DELETE /recording-sessions': () => ok(4),
    });
    await renderSignedIn(page());
    await fireEvent.press(within(await screen.findByLabelText('تسجيل التحلية')).getByRole('button', { name: 'حذف' }));
    expect(await screen.findByText('حذف جلسة التسجيل')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تأكيد الحذف' }));
    expect(await screen.findByText('تم حذف التسجيل.')).toBeOnTheScreen();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/recording-sessions/r1') && init.method === 'DELETE')).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'مسح كل التسجيلات' }));
    expect(await screen.findByText('مسح جميع التسجيلات')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تأكيد المسح' }));
    expect(await screen.findByText('تم حذف 4 تسجيل.')).toBeOnTheScreen();
  });

  it('opens the plates of a recording', async () => {
    routeFetch({ 'GET /recording-sessions': () => ok(list) });
    await renderSignedIn(page());
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل التحلية' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'عرض اللوحات' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/recording-plates', params: { id: 'r1', name: 'التحلية' } }));
  });
});

describe('RecordingPlatesScreen', () => {
  it('shows all plates or the wanted ones, searches and copies', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'r1', name: 'التحلية' });
    routeFetch({
      'GET /recording-sessions/r1/plates': () => paged([plate(1), plate(2, true)]),
      'GET /recording-sessions/r1/matched': () => paged([plate(2, true)]),
    });
    await renderSignedIn(<RecordingPlatesScreen />);
    expect(await screen.findByLabelText('لوحة ا ب ج 1234')).toBeOnTheScreen();
    expect(screen.getByText('الراجحي')).toBeOnTheScreen();
    expect(screen.getByText('كامري 2020')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ كل اللوحات' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ا ب ج 1234\nس ص ع 99');

    await fireEvent.press(screen.getByRole('tab', { name: 'المطلوبة' }));
    await waitFor(() => expect(screen.queryByLabelText('لوحة ا ب ج 1234')).toBeNull());
    expect(screen.getByLabelText('لوحة س ص ع 99')).toBeOnTheScreen();
  });
});

describe('UploadResults', () => {
  it('says how many plates came out, and pops up the wanted ones with the alarm', async () => {
    routeFetch({});
    const uploads = new RecordingUploads({ client: api, deleteFile: jest.fn(), pollEveryMs: 1, pollForMs: 1 });
    await renderSignedIn(<UploadResults uploads={uploads} />);
    await act(() => {
      (uploads as unknown as { emit: (e: unknown) => void }).emit({
        kind: 'done',
        serverId: 's1',
        displayName: 'التحلية',
        plates: 7,
        matched: [plate(2, true)],
      });
    });
    expect(screen.getByText('تم تفريغ التسجيل بنجاح واستخراج 7 لوحة')).toBeOnTheScreen();
    expect(screen.getByText(MATCHED_TITLE)).toBeOnTheScreen();
    expect(screen.getByLabelText('لوحة مطلوبة س ص ع 99')).toBeOnTheScreen();
    expect(alerts.wanted).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));
    expect(alerts.stop).toHaveBeenCalled();
  });

  it('shows each upload with wanted plates in turn', async () => {
    routeFetch({});
    const uploads = new RecordingUploads({ client: api, deleteFile: jest.fn(), pollEveryMs: 1, pollForMs: 1 });
    await renderSignedIn(<UploadResults uploads={uploads} />);
    const emit = (uploads as unknown as { emit: (e: unknown) => void }).emit.bind(uploads);
    await act(() => {
      emit({ kind: 'done', serverId: 's1', displayName: 'التحلية', plates: 3, matched: [plate(2, true)] });
      emit({ kind: 'done', serverId: 's2', displayName: 'العليا', plates: 4, matched: [{ ...plate(5, true), normalizedPlate: 'درس7' }] });
    });
    expect(screen.getByText('1 لوحة مطلوبة في تسجيل «التحلية»')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));
    expect(screen.getByText('1 لوحة مطلوبة في تسجيل «العليا»')).toBeOnTheScreen();
    expect(screen.getByLabelText('لوحة مطلوبة د ر س 7')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));
    expect(screen.queryByText(MATCHED_TITLE)).toBeNull();
  });

  it('tells about a failed upload and a failed transcription', async () => {
    routeFetch({});
    const uploads = new RecordingUploads({ client: api, deleteFile: jest.fn(), pollEveryMs: 1, pollForMs: 1 });
    await renderSignedIn(<UploadResults uploads={uploads} />);
    const emit = (uploads as unknown as { emit: (e: unknown) => void }).emit.bind(uploads);
    await act(() => emit({ kind: 'uploadFailed', id: 'p1', message: 'لا يوجد اتصال بالإنترنت.' }));
    expect(screen.getByText(/تعذّر رفع التسجيل: لا يوجد اتصال بالإنترنت\./)).toBeOnTheScreen();
    await act(() => emit({ kind: 'failed', serverId: 's1', displayName: 'العليا', error: 'x' }));
    expect(screen.getByText('فشل تفريغ «العليا». أعد المحاولة من بطاقته في صفحة التسجيل.')).toBeOnTheScreen();
  });
});
