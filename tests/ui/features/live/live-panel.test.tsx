import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { LiveCheckPanel } from '@/features/live/LiveCheckPanel';
import { GPS_LOCKED, LISTEN_HINT, NO_REFERENCE, START_LABEL } from '@/features/live/LiveDock';
import { LIVE_MESSAGES } from '@/features/live/session';
import { useLiveStore } from '@/features/live/store';
import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { alerts } from '@/lib/alerts';

import { ok, routeFetch } from '../../../utils/api';
import { checkFile, signedInAs } from '../../../utils/auth';
import { fakeHub, liveDeps } from '../../../utils/live';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(async () => true),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  enableNetworkProviderAsync: jest.fn(async () => undefined),
}));
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn(), sessionEnded: jest.fn() }, isRecordingActive: () => false }));

const plate = (id: number, isMatched = false) => ({
  id,
  normalizedPlate: isMatched ? 'سصع99' : 'ابج1234',
  vehicleType: 'كامري',
  isMatched,
  locationLink: null,
  checkedAt: '2026-12-05T09:00:00',
  bankName: isMatched ? 'الراجحي' : null,
  vehicleTypeInCheckFile: null,
});

const row = (id: number, normalizedPlate: string, isMatched = false) => ({
  id,
  normalizedPlate,
  locationLink: null,
  checkedAt: '2026-12-04T09:00:00',
  district: 'الملز',
  street: 'التحلية',
  recorderName: 'خالد',
  vehicleType: null,
  isMatched,
});

type Row = ReturnType<typeof row>;

function server(files: unknown[] = [checkFile()], rows: Row[] = []) {
  return routeFetch({
    'GET /check-files': () => ok(files),
    'GET /check-sessions/plates': () => ok({ items: rows, pageNumber: 1, pageSize: 200, totalCount: rows.length, totalPages: 1 }),
    'GET /check-sessions': () => ok(rows.length ? [{ id: 'old', totalPlates: rows.length, matchedCount: rows.filter((r) => r.isMatched).length }] : []),
    'DELETE /check-sessions': () => ok(1),
  });
}

const renderPanel = (hub = fakeHub(), deps = liveDeps(hub)) =>
  renderSignedIn(
    <LocationGuardProvider>
      <LiveCheckPanel deps={deps} />
    </LocationGuardProvider>,
  );

async function begin() {
  await waitFor(() => expect(screen.getByRole('button', { name: START_LABEL })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: START_LABEL }));
}

beforeEach(async () => {
  await signedInAs('User');
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  useLiveStore.setState({ status: 'idle', session: null, plates: [], wanted: [], ownerId: 'u1', startedAt: null, lastPlateAt: null, notice: null });
});
afterEach(() => useLiveStore.setState({ status: 'idle' }));

describe('LiveCheckPanel', () => {
  it('stays locked until the GPS is on, with a button to turn it on', async () => {
    Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
    server();
    await renderPanel();
    expect(await screen.findByText(/خدمة الموقع \(GPS\) متوقفة/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: START_LABEL })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: GPS_LOCKED }));
    expect(Location.enableNetworkProviderAsync).toHaveBeenCalled();
  });

  it('stays locked without an active check file', async () => {
    server([checkFile({ isActive: false })]);
    await renderPanel();
    expect(await screen.findByRole('button', { name: NO_REFERENCE })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: START_LABEL })).toBeNull();
  });

  it('starts, listens, shows plates as they come, and ends', async () => {
    server([checkFile()], [row(90, 'هوي88', true)]);
    const hub = fakeHub();
    await renderPanel(hub);
    await begin();
    expect(await screen.findByText(LISTEN_HINT)).toBeOnTheScreen();
    expect(screen.getByLabelText('مدة الجلسة')).toHaveTextContent('00:00');

    await act(() => {
      hub.emit('PlateChecked', plate(1));
      hub.emit('PlateChecked', plate(2, true));
    });
    // The wanted one opens by itself, over the table.
    expect(screen.getByText('تم رصد لوحة مطابقة!')).toBeOnTheScreen();
    expect(screen.getByText('الراجحي')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تم' }));
    expect(alerts.stop).toHaveBeenCalled();
    expect(screen.queryByText('تم رصد لوحة مطابقة!')).toBeNull();
    // With the plates checked before, from the server.
    expect(await screen.findByLabelText('لوحات مفحوصة: 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('لوحات مطلوبة: 2')).toBeOnTheScreen();
    expect(screen.getByLabelText('صف ه و ي 88')).toBeOnTheScreen();

    // Its plates can be corrected while it runs.
    await fireEvent.press(screen.getByRole('button', { name: 'حذف ا ب ج 1234' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إلغاء' }));

    await fireEvent.press(screen.getByRole('button', { name: 'إنهاء' }));
    expect(await screen.findByText('انتهت الجلسة. اللوحات محفوظة في سجل التشييك.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: START_LABEL })).toBeOnTheScreen();
  });

  it('shows several wanted plates one after the other', async () => {
    server();
    const hub = fakeHub();
    await renderPanel(hub);
    await begin();
    await screen.findByText(LISTEN_HINT);
    await act(() => {
      hub.emit('PlateChecked', plate(1, true));
      hub.emit('PlateChecked', { ...plate(2, true), normalizedPlate: 'هوي88' });
    });
    expect(screen.getByRole('button', { name: 'نسخ اللوحة ه و ي 88' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تم' }));
    expect(screen.getByRole('button', { name: 'نسخ اللوحة س ص ع 99' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تم' }));
    expect(screen.queryByText('تم رصد لوحة مطابقة!')).toBeNull();
  });

  it('ends the session when the panel goes away (sign-out)', async () => {
    server();
    const hub = fakeHub();
    const deps = liveDeps(hub);
    const view = await renderPanel(hub, deps);
    await begin();
    await screen.findByText(LISTEN_HINT);
    await act(async () => view.unmount());
    await waitFor(() => expect(hub.hub.stop).toHaveBeenCalled());
    expect(deps.background.stop).toHaveBeenCalled();
    expect(deps.stopWatch).toHaveBeenCalled();
  });

  it("shows why a start failed", async () => {
    server();
    const hub = fakeHub({ answerStart: false });
    await renderPanel(hub);
    await begin();
    await act(() => hub.emit('Error', { message: 'تعذّر بدء جلسة التشييك.' }));
    expect(await screen.findByText('تعذّر بدء جلسة التشييك.')).toBeOnTheScreen();
  });

  it('shows earlier plates with their details, searches them, and deletes everything only after confirming', async () => {
    const fetchMock = server([checkFile()], [row(1, 'ابج1234'), row(2, 'سصع99', true)]);
    await renderPanel();
    await fireEvent.press(await screen.findByLabelText('صف س ص ع 99'));
    expect(screen.getByText('لوحة مطابقة')).toBeOnTheScreen();
    expect(screen.getByText('المسجل:')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تم' }));

    await fireEvent.changeText(screen.getByLabelText('ابحث في اللوحات'), 'ابج');
    await waitFor(() => expect(screen.queryByLabelText('صف س ص ع 99')).toBeNull());
    expect(screen.getByLabelText('صف ا ب ج 1234')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'مسح الكل' }));
    const deleted = () => fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE');
    expect(deleted()).toBe(false);
    await fireEvent.press((await screen.findAllByRole('button', { name: 'مسح الكل' })).at(-1)!);
    expect(await screen.findByText('تم حذف 1 جلسة.')).toBeOnTheScreen();
    expect(deleted()).toBe(true);
  });

  it('tells the user when the AI service drops, keeping the plates', async () => {
    server();
    const hub = fakeHub();
    await renderPanel(hub);
    await begin();
    await screen.findByText(LISTEN_HINT);
    await act(async () => {
      hub.emit('PlateChecked', plate(1));
      hub.emit('AiDisconnected', { message: 'x' });
    });
    expect(screen.getByLabelText('صف ا ب ج 1234')).toBeOnTheScreen();
    // One new session opens by itself; a second drop ends it.
    expect(await screen.findByText(LIVE_MESSAGES.resumed)).toBeOnTheScreen();
    await act(async () => hub.emit('AiDisconnected', { message: 'x' }));
    expect(await screen.findByText(LIVE_MESSAGES.aiDisconnected)).toBeOnTheScreen();
  });
});
