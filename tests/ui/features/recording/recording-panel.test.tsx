import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Location from 'expo-location';

import { api } from '@/api';
import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { RecordingUploads, savePending, usePendingRecordings } from '@/features/recording/pending';
import { RecordingPanel } from '@/features/recording/RecordingPanel';
import { EMPTY_INFO, useRecorderStore, useRecordingForm } from '@/features/recording/store';
import { alerts } from '@/lib/alerts';
import { getFreshFix } from '@/lib/location';

import { ok, requestOf, routeFetch } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';
import { recorderDeps } from '../../../utils/recording';

jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(async () => true),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  enableNetworkProviderAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('@/features/recording/storage', () => ({
  keepRecordingFile: jest.fn(async (_uri: string, id: string) => `file:///docs/recordings/${id}.m4a`),
  copyRecordingFile: jest.fn(async (_uri: string, id: string) => `file:///docs/recordings/${id}.mp3`),
  deleteRecordingFile: jest.fn(),
}));
jest.mock('@/lib/location', () => ({ ...jest.requireActual('@/lib/location'), getFreshFix: jest.fn() }));
jest.mock('@/lib/alerts', () => ({
  alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn(), gentle: jest.fn(), countdownPulse: jest.fn() },
}));

const START = 'بدء التسجيل';

function uploadsSpy() {
  const uploads = new RecordingUploads({ client: api, deleteFile: jest.fn(), pollEveryMs: 1000, pollForMs: 1000 });
  jest.spyOn(uploads, 'enqueue').mockImplementation(() => undefined);
  jest.spyOn(uploads, 'enqueueAll').mockImplementation(() => undefined);
  return uploads;
}

function renderPanel(deps = recorderDeps({ save: jest.fn((draft) => savePending(draft, 'p1')) }), uploads = uploadsSpy()) {
  routeFetch({
    'POST /recording-sessions/manual-check': () =>
      ok({
        sessionId: 'm1',
        displayName: 'التحلية',
        plate: {
          id: 3,
          normalizedPlate: 'سصع99',
          notes: null,
          vehicleType: null,
          street: 'التحلية',
          district: 'السليمانية',
          recordedAt: '2026-12-05T09:00:00',
          locationLink: null,
          recorderName: 'خالد',
          isMatched: true,
          bankName: 'الراجحي',
          vehicleTypeInCheckFile: 'كامري',
        },
      }),
  });
  return {
    deps,
    uploads,
    view: renderSignedIn(
      <LocationGuardProvider>
        <RecordingPanel deps={deps} uploads={uploads} />
      </LocationGuardProvider>,
    ),
  };
}

async function fillInfo() {
  await fireEvent.changeText(screen.getByLabelText('اسم المسجل *'), 'خالد');
  await fireEvent.changeText(screen.getByLabelText('الحي *'), 'السليمانية');
  await fireEvent.changeText(screen.getByLabelText('الشارع الحالي *'), 'التحلية');
}

beforeEach(async () => {
  await signedInAs('User');
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  jest.mocked(getFreshFix).mockResolvedValue({ latitude: 24.7, longitude: 46.7, accuracy: 5, timestamp: 1 });
  useRecorderStore.getState().reset();
  useRecordingForm.setState({ info: EMPTY_INFO, mode: 'Auto' });
  usePendingRecordings.setState({ items: [] });
});

describe('RecordingPanel', () => {
  it('stays locked until the GPS is on', async () => {
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
    await renderPanel().view;
    expect(await screen.findByText(/خدمة الموقع \(GPS\) متوقفة/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'تفعيل الـ GPS لبدء التسجيل' })).toBeDisabled();
  });

  it('asks for the recorder, district and street before recording', async () => {
    const { deps, view } = renderPanel();
    await view;
    await waitFor(() => expect(screen.getByRole('button', { name: START })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: START }));
    expect(screen.getByText('أكمل أولاً: اسم المسجل، الحي، الشارع.')).toBeOnTheScreen();
    expect(screen.getByText('اسم المسجل إلزامي')).toBeOnTheScreen();
    expect(deps.recorder.record).not.toHaveBeenCalled();
  });

  it('records, pauses, resumes, and on "تفريغ" keeps the file and uploads it', async () => {
    const { deps, uploads, view } = renderPanel();
    await view;
    await waitFor(() => expect(screen.getByRole('button', { name: START })).toBeEnabled());
    await fillInfo();
    await fireEvent.press(screen.getByRole('button', { name: START }));

    expect(await screen.findByLabelText('مدة التسجيل')).toHaveTextContent('00:00 / 05:00');
    expect(deps.tracker.watch).toHaveBeenCalledWith(2000, expect.any(Function));
    await act(() => deps.gps({ accuracy: 60 }));
    expect(screen.getByLabelText('نقاط الموقع: 1')).toBeOnTheScreen();
    expect(screen.getByText(/إشارة الموقع ضعيفة/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'إيقاف مؤقت' }));
    await fireEvent.press(screen.getByRole('button', { name: 'استئناف' }));
    expect(deps.recorder.record).toHaveBeenCalledTimes(2);
    await fireEvent.press(screen.getByRole('button', { name: 'إيقاف مؤقت' }));
    await fireEvent.press(screen.getByRole('button', { name: 'تفريغ' }));

    await waitFor(() => expect(uploads.enqueue).toHaveBeenCalledWith('p1'));
    expect(usePendingRecordings.getState().items).toHaveLength(1);
    expect(screen.getByRole('button', { name: START })).toBeOnTheScreen();
  });

  it('"حذف" throws the paused recording away after asking', async () => {
    const { deps, view } = renderPanel();
    await view;
    await waitFor(() => expect(screen.getByRole('button', { name: START })).toBeEnabled());
    await fillInfo();
    await fireEvent.press(screen.getByRole('button', { name: START }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إيقاف مؤقت' }));
    await fireEvent.press(screen.getByRole('button', { name: 'حذف' }));
    expect(deps.drop).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole('button', { name: 'تأكيد الحذف' }));
    await waitFor(() => expect(deps.drop).toHaveBeenCalled());
    expect(usePendingRecordings.getState().items).toEqual([]);
    expect(await screen.findByRole('button', { name: START })).toBeOnTheScreen();
  });

  it('shows recordings waiting on the phone, with "تفريغ الكل"', async () => {
    await savePending(
      {
        info: { recorderName: 'خالد', district: 'الورود', street: 'العليا', excelSheetName: '' },
        trackingMode: 'Auto',
        trackingIntervalSeconds: 2,
        uri: 'file:///cache/a.m4a',
        durationMs: 61_000,
        points: [],
        recordedAt: 1,
      },
      'old',
    );
    usePendingRecordings.getState().patch('old', { state: 'failed', error: 'لا يوجد اتصال بالإنترنت.' });
    const { uploads, view } = renderPanel();
    await view;
    expect(screen.getByText('توجد ملفات معلّقة اضغط لتفريغ الكل (1)')).toBeOnTheScreen();
    expect(screen.getByText('لا يوجد اتصال بالإنترنت.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تفريغ الكل' }));
    expect(uploads.enqueueAll).toHaveBeenCalled();
  });

  it('uploads an existing audio file after checking it', async () => {
    const { uploads, view } = renderPanel();
    await view;
    await fillInfo();
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///picked/a.flac', name: 'a.flac', size: 10, mimeType: 'audio/flac', lastModified: 1 }],
    } as never);
    await fireEvent.press(screen.getByRole('button', { name: 'تفريغ ملف صوتي موجود' }));
    expect(await screen.findByText(/صيغة غير مدعومة/)).toBeOnTheScreen();

    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///picked/b.mp3', name: 'b.mp3', size: 10, mimeType: 'audio/mpeg', lastModified: 1 }],
    } as never);
    await fireEvent.press(screen.getByRole('button', { name: 'تفريغ ملف صوتي موجود' }));
    await waitFor(() => expect(uploads.enqueue).toHaveBeenCalled());
    expect(usePendingRecordings.getState().items[0]).toMatchObject({ fileUri: expect.stringMatching(/\.mp3$/), points: [] });
  });

  it('a wanted plate typed in during the recording pauses it and sounds the alarm', async () => {
    const { deps, view } = renderPanel();
    await view;
    await waitFor(() => expect(screen.getByRole('button', { name: START })).toBeEnabled());
    await fillInfo();
    await fireEvent.press(screen.getByRole('button', { name: START }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إدراج لوحات' }));

    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'س ص ع 99');
    await fireEvent.press(screen.getByRole('button', { name: 'فحص اللوحة' }));

    expect(await screen.findByText('مطلوبة')).toBeOnTheScreen();
    expect(deps.recorder.pause).toHaveBeenCalled();
    expect(alerts.wanted).toHaveBeenCalled();
    const fetchMock = global.fetch as unknown as jest.Mock;
    const call = fetchMock.mock.calls.findIndex(([url]: [string]) => url.includes('/recording-sessions/manual-check'));
    expect(requestOf(fetchMock, call).body).toMatchObject({
      plateNumber: 'سصع99',
      recorderName: 'خالد',
      district: 'السليمانية',
      street: 'التحلية',
      latitude: 24.7,
      longitude: 46.7,
    });
  });
});
