import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { CertificatesScreen } from '@/features/certificates/CertificatesScreen';
import { CertificateViewer } from '@/features/certificates/CertificateViewer';
import { saveToDevice, shareFile } from '@/lib/files';

import { fail, ok, requestOf, routeFetch, transfers } from '../../../utils/api';
import { permissionsReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})) }));
jest.mock('@/features/files/pick', () => ({
  downloadTarget: jest.fn((name: string) => `file:///cache/downloads/1/${name}`),
  fileNameOf: (uri: string) => decodeURIComponent(uri.split('/').at(-1) ?? ''),
}));
jest.mock('@/lib/files', () => ({
  ...jest.requireActual('@/lib/files'),
  saveToDevice: jest.fn(async () => 'saved'),
  shareFile: jest.fn(async () => undefined),
}));

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'c1',
  fileName: 'شهادة-1.pdf',
  plateDisplay: 'ا ب ج 1234',
  normalizedPlate: 'ابج1234',
  make: 'تويوتا',
  model: 'كامري',
  color: 'أبيض',
  lessor: 'شركة الإيجار',
  status: 'Extracted',
  needsReview: false,
  batchNo: 7,
  addedAt: '2026-12-05T08:00:00Z',
  driveCreatedAt: '2026-12-04T08:00:00Z',
  isRemovedFromDrive: false,
  ...overrides,
});

const detail = (overrides: Record<string, unknown> = {}) => ({
  ...item(),
  provider: 'Gemini',
  plateLetters: 'ابج',
  plateDigits: '1234',
  statusNote: null,
  isManuallyEdited: true,
  hasLocalCopy: true,
  parentFolderId: null,
  driveModifiedAt: null,
  fileSize: 1000,
  extractionAttempts: 2,
  extractedAt: '2026-12-05T08:01:00Z',
  ...overrides,
});

const page = (items: unknown[], totalCount = items.length) => ok({ items, pageNumber: 1, pageSize: 20, totalCount });

const batch = (overrides: Record<string, unknown> = {}) => ({
  batchNo: 7,
  createdAt: '2026-12-05T08:00:00Z',
  total: 10,
  extracted: 6,
  needsReview: 1,
  failed: 1,
  pending: 2,
  isReady: false,
  ...overrides,
});

const status = {
  driveConfigured: true,
  driveState: 'Ok',
  driveAccountEmail: 'drive@example.com',
  lastSyncAt: '2026-12-05T09:00:00Z',
  lastSyncNewFiles: 3,
  lastError: null,
  latestBatchNo: 7,
  pending: 2,
  processing: 1,
  extracted: 40,
  needsReview: 4,
  failed: 5,
  indexed: 1000,
  removedFromDrive: 2,
  baselinePhase: 'Completed',
  baselineCompletedAt: '2026-12-01T00:00:00Z',
};

function server(extra: Parameters<typeof routeFetch>[0] = {}) {
  return routeFetch({
    'GET /certificates': () => page([item(), item({ id: 'c2', plateDisplay: null, status: 'Failed', make: null, model: null, color: null, lessor: null })], 45),
    'GET /certificates/c1': () => ok(detail()),
    'GET /certificates/batches/latest': () => ok(batch()),
    'GET /certificates/batches': () => ok({ items: [batch(), batch({ batchNo: 6, isReady: true, pending: 0 })], pageNumber: 1, pageSize: 20, totalCount: 2 }),
    'GET /Auth/me/permissions': () => ok(permissionsReply()),
    'GET /admin/certificates/status': () => ok(status),
    ...extra,
  });
}

beforeEach(async () => {
  await signedInAs('User');
});

describe('CertificatesScreen', () => {
  it('lists certificates with their plate, status, batch and vehicle, and pages them', async () => {
    const fetchMock = server();
    await renderSignedIn(<CertificatesScreen />);
    expect(await screen.findByText('ا ب ج 1234')).toBeOnTheScreen();
    expect(screen.getByText('بدون لوحة مستخرجة')).toBeOnTheScreen();
    expect(screen.getByText('مستخرجة')).toBeOnTheScreen();
    expect(screen.getByText('فشلت')).toBeOnTheScreen();
    expect(screen.getByText('تويوتا • كامري • أبيض • شركة الإيجار')).toBeOnTheScreen();
    expect(screen.getAllByText(/دفعة 7/).length).toBeGreaterThan(0);
    expect(requestOf(fetchMock).query.get('scope')).toBe('all');

    await fireEvent.press(screen.getByRole('button', { name: 'التالية' }));
    await waitFor(() => expect(fetchMock.mock.calls.some((_c, i) => requestOf(fetchMock, i).query.get('pageNumber') === '2')).toBe(true));
  });

  it('filters by today, extracted and batch, searches, and includes old indexed files', async () => {
    const fetchMock = server();
    await renderSignedIn(<CertificatesScreen />);
    await screen.findByText('ا ب ج 1234');
    const last = () => requestOf(fetchMock, fetchMock.mock.calls.map((_c, i) => i).filter((i) => requestOf(fetchMock, i).path === '/certificates').at(-1)!).query;

    await fireEvent.press(screen.getByRole('tab', { name: 'اليوم' }));
    await waitFor(() => expect(last().get('scope')).toBe('today'));
    expect(last().get('tzOffsetMinutes')).toBe(String(-new Date().getTimezoneOffset()));

    await fireEvent.press(screen.getByRole('tab', { name: 'المستخرجة' }));
    await waitFor(() => expect(last().get('status')).toBe('Extracted'));

    await fireEvent.press(screen.getByRole('tab', { name: 'حسب الدفعة' }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'دفعة 6' }));
    await waitFor(() => expect(last().get('batchNo')).toBe('6'));

    await fireEvent.changeText(screen.getByPlaceholderText('بحث باللوحة أو اسم الملف'), 'ابج');
    await waitFor(() => expect(last().get('searchTerm')).toBe('ابج'));

    await fireEvent(screen.getByRole('switch', { name: 'إظهار الملفات القديمة المفهرسة' }), 'valueChange', true);
    await waitFor(() => expect(last().get('includeHistorical')).toBe('true'));
  });

  it('opens the detail with every field and the PDF viewer', async () => {
    server();
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل ا ب ج 1234' }));
    expect(await screen.findByText('عدد محاولات الاستخراج')).toBeOnTheScreen();
    expect(screen.getByText('2')).toBeOnTheScreen();
    expect(screen.getByText('مُعدلة يدوياً')).toBeOnTheScreen();
    expect(screen.getByText('نسخة محلية متاحة')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'تعديل' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'إعادة المعالجة' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'عرض الشهادة' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/certificate-viewer', params: { id: 'c1', name: 'شهادة-1.pdf' } });
  });

  it('shows batches with their totals and sorts one with the chosen type', async () => {
    const fetchMock = server({
      'POST /certificates/sort': () => ok({ referralJobId: 'j9', batchNo: 6, platesSent: 8, duplicatePlates: 0, skippedWithoutPlate: 0, skippedFailed: 0 }),
    });
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'الدفعات' }));
    expect(await screen.findByText(/أحدث دفعة: 7/)).toBeOnTheScreen();
    const card = screen.getByLabelText('الدفعة 6');
    expect(within(card).getByText('10 إجمالي • 6 مستخرجة • 1 مراجعة • 1 فشلت')).toBeOnTheScreen();
    expect(within(screen.getByLabelText('الدفعة 7')).getByRole('button', { name: 'فرز الدفعة 7' })).toBeDisabled();

    await fireEvent.press(within(card).getByRole('button', { name: 'فرز الدفعة 6' }));
    await fireEvent.press(await screen.findByRole('radio', { name: /كلي/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'بدء الفرز' }));
    expect(await screen.findByText('أُرسلت 8 لوحة من الدفعة 6.')).toBeOnTheScreen();
    const sort = fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i)).find((r) => r.path === '/certificates/sort')!;
    expect(sort.body).toEqual({ batchNo: 6, filterType: 'Full' });
  });

  it('hides batch sorting without the sort permission', async () => {
    server({ 'GET /Auth/me/permissions': () => ok(permissionsReply({ canSort: false })) });
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'الدفعات' }));
    await screen.findByLabelText('الدفعة 6');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'فرز الدفعة 6' })).toBeNull());
  });

  it('gives an admin the same screen as a user, without the Drive tab', async () => {
    await signedInAs('Admin');
    server();
    await renderSignedIn(<CertificatesScreen />);
    await screen.findByText('ا ب ج 1234');
    expect(screen.queryByRole('tab', { name: 'مزامنة Drive' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'تفاصيل ا ب ج 1234' }));
    await screen.findByText('عدد محاولات الاستخراج');
    expect(screen.queryByRole('button', { name: 'تعديل' })).toBeNull();
  });
});

describe('Drive tab (super admin)', () => {
  beforeEach(async () => {
    await signedInAs('SuperAdmin');
  });

  it('shows the status and KPIs, syncs now, and checks Drive live', async () => {
    const fetchMock = server({
      'POST /admin/certificates/sync': () => ok(true, 'بدأت المزامنة في الخلفية.'),
      'POST /admin/certificates/drive-check': () =>
        ok({
          accountEmail: 'drive@example.com',
          changesApiAvailable: true,
          sharedFolderRoots: 4,
          moreSharedFolderRoots: false,
          latestPdfs: [{ driveFileId: 'f1', name: 'جديد.pdf', createdAt: '2026-12-05T09:00:00Z', parentId: null, indexedStatus: null }],
          pendingPdfChangesPeek: 2,
          errors: [],
        }),
    });
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'مزامنة Drive' }));
    expect(await screen.findByText('متصل')).toBeOnTheScreen();
    expect(screen.getByText('drive@example.com')).toBeOnTheScreen();
    expect(screen.getByText('مستخرجة: 40')).toBeOnTheScreen();
    expect(screen.getByText('فشلت: 5')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'مزامنة الآن' }));
    expect(await screen.findByText('بدأت المزامنة في الخلفية.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'فحص Drive مباشر' }));
    expect(await screen.findByText('جديد.pdf (غير مفهرس)')).toBeOnTheScreen();
    expect(screen.getByText('مجلدات مشتركة: 4')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'فحص الاتصال' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some((_c, i) => requestOf(fetchMock, i).path === '/admin/certificates/status' && requestOf(fetchMock, i).query.get('check') === 'true')).toBe(true),
    );
  });

  it('shows sync details', async () => {
    server({
      'GET /admin/certificates/sync-status': () =>
        ok({
          baselinePhase: 'Completed',
          baselineStartedAt: null,
          baselineCompletedAt: null,
          extractCutoff: null,
          baselineNodesListed: 10,
          baselineFilesListed: 20,
          baselineFilesInScope: 15,
          changesTokenSaved: true,
          lastChangesSyncAt: null,
          reconcileWatermark: null,
          lastRunStartedAt: null,
          lastRunFinishedAt: null,
          runInProgress: true,
          lastRunStats: null,
          lastError: null,
          lastErrorAt: null,
          consecutiveFailures: 0,
          driveNodes: 100,
          driveNodesInScope: 90,
          sharedRoots: 3,
          foldersAwaitingScan: 1,
          certificatesByStatus: { Pending: 2 },
          pendingWaitingRetry: 1,
          oldestPendingDiscoveredAt: null,
          activeExtractionWorkers: 2,
          extractionWorkerLimit: 4,
          driveApi: { requests: 500, retries: 3, throttled: 1, failures: 0, lastThrottledAt: null, lastFailure: null },
        }),
    });
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'مزامنة Drive' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل المزامنة' }));
    expect(await screen.findByText('عمال الاستخراج: 2 / 4')).toBeOnTheScreen();
    expect(screen.getByText('مزامنة تعمل الآن')).toBeOnTheScreen();
    expect(screen.getByText('طلبات Drive: 500 • إعادة: 3 • تقييد: 1 • أخطاء: 0')).toBeOnTheScreen();
  });

  it('rebuilds the index after confirming, and retries failed ones with the stuck', async () => {
    const fetchMock = server({
      'POST /admin/certificates/index/rebuild': () => fail(409, 'الفهرسة الأولى لسه ماخلصتش (أو ماابتدتش)، شغّل مزامنة عادية وهي هتكمّل.'),
      'POST /admin/certificates/retry-failed': () => ok({ requeued: 6 }, 'اتضافت للمعالجة من جديد.'),
    });
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'مزامنة Drive' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إعادة بناء الفهرس' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'إعادة البناء' }).at(-1)!);
    expect(await screen.findByText('الفهرسة الأولى لسه ماخلصتش (أو ماابتدتش)، شغّل مزامنة عادية وهي هتكمّل.')).toBeOnTheScreen();

    await fireEvent(screen.getByRole('switch', { name: 'تشمل العالقة' }), 'valueChange', true);
    await fireEvent.press(screen.getByRole('button', { name: 'إعادة محاولة الفاشلة' }));
    expect(await screen.findByText('أُعيدت 6 شهادة للمعالجة.')).toBeOnTheScreen();
    const retry = fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i)).find((r) => r.path === '/admin/certificates/retry-failed')!;
    expect(retry.query.get('includeStuck')).toBe('true');
  });

  it('retries one certificate and edits it by hand from the detail', async () => {
    const fetchMock = server({
      'POST /admin/certificates/c1/retry': () => ok({ requeued: 1 }, 'اتضافت للمعالجة من جديد.'),
      'PATCH /admin/certificates/c1': () => ok(detail({ plateDisplay: 'س ص 99', plateLetters: 'سص', plateDigits: '99' }), 'تم الحفظ.'),
    });
    await renderSignedIn(<CertificatesScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل ا ب ج 1234' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إعادة المعالجة' }));
    expect(await screen.findByText('اتضافت للمعالجة من جديد.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'تعديل' }));
    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'سصعد');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('حروف اللوحة لازم تكون من 1 إلى 3 حروف عربية.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'س ص');
    await fireEvent.changeText(screen.getByLabelText('أرقام اللوحة'), '99');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('تم الحفظ.')).toBeOnTheScreen();
    const patch = fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i)).find((r) => r.method === 'PATCH')!;
    expect(patch.body).toMatchObject({ plateLetters: 'سص', plateDigits: '99', make: 'تويوتا' });
  });
});

describe('CertificateViewer', () => {
  it('downloads the PDF, pages through it, saves and shares it', async () => {
    transfers().download.mockResolvedValueOnce('file:///cache/downloads/1/شهادة-1.pdf');
    await renderSignedIn(<CertificateViewer id="c1" name="شهادة-1.pdf" />);
    expect(await screen.findByText('صفحة 1 من 3')).toBeOnTheScreen();
    expect(transfers().download.mock.calls[0]![0]).toMatchObject({ url: expect.stringMatching(/\/api\/certificates\/c1\/view$/) });

    await fireEvent.press(screen.getByRole('button', { name: 'الصفحة التالية' }));
    expect(await screen.findByText('صفحة 2 من 3')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'الصفحة السابقة' }));
    expect(await screen.findByText('صفحة 1 من 3')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'الصفحة السابقة' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'حفظ على الهاتف' }));
    expect(saveToDevice).toHaveBeenCalledWith('file:///cache/downloads/1/شهادة-1.pdf', 'شهادة-1.pdf', 'application/pdf');
    await fireEvent.press(screen.getByRole('button', { name: 'مشاركة' }));
    expect(shareFile).toHaveBeenCalledWith('file:///cache/downloads/1/شهادة-1.pdf', 'application/pdf');
  });

  it('says when the file cannot be opened', async () => {
    transfers().download.mockRejectedValueOnce(Object.assign(new Error('not found'), { status: 404 }));
    await renderSignedIn(<CertificateViewer id="c1" name="x.pdf" />);
    expect(await screen.findByRole('button', { name: 'إعادة المحاولة' })).toBeOnTheScreen();
  });
});
