import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { GPS_LOCKED, LISTEN_HINT, LiveCheckPanel } from '@/features/live/LiveCheckPanel';
import { LIVE_MESSAGES } from '@/features/live/session';
import { useLiveStore } from '@/features/live/store';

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
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn() } }));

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

function server(files: unknown[] = [checkFile()]) {
  routeFetch({ 'GET /check-files': () => ok(files) });
}

beforeEach(async () => {
  await signedInAs('User');
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  useLiveStore.setState({ status: 'idle', session: null, plates: [], startedAt: null, lastPlateAt: null, notice: null });
});
afterEach(() => useLiveStore.setState({ status: 'idle' }));

describe('LiveCheckPanel', () => {
  it('stays locked until the GPS is on, with a button to turn it on', async () => {
    Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
    server();
    await renderSignedIn(<LiveCheckPanel deps={liveDeps(fakeHub())} />);
    // The button reads the same while the GPS is still being checked: wait for the answer.
    expect(await screen.findByText(/خدمة الموقع \(GPS\) متوقفة/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: GPS_LOCKED })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'تشغيل' }));
    expect(Location.enableNetworkProviderAsync).toHaveBeenCalled();
  });

  it('stays locked without an active check file', async () => {
    server([checkFile({ isActive: false })]);
    await renderSignedIn(<LiveCheckPanel deps={liveDeps(fakeHub())} />);
    expect(await screen.findByText(/لا يوجد ملف تشييك نشط/)).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByRole('button', { name: 'بدء التشييك المباشر' })).toBeDisabled());
  });

  it('starts, listens, shows plates as they come, and ends', async () => {
    server();
    const hub = fakeHub();
    await renderSignedIn(<LiveCheckPanel deps={liveDeps(hub)} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'بدء التشييك المباشر' })).toBeEnabled());

    await fireEvent.press(screen.getByRole('button', { name: 'بدء التشييك المباشر' }));
    expect(await screen.findByText('يستمع الآن — جلسة 1')).toBeOnTheScreen();
    expect(screen.getByText(LISTEN_HINT)).toBeOnTheScreen();

    await act(() => {
      hub.emit('PlateChecked', plate(1));
      hub.emit('PlateChecked', plate(2, true));
    });
    expect(screen.getByText('اللوحات (2)')).toBeOnTheScreen();
    expect(screen.getByText('1 مطلوبة')).toBeOnTheScreen();
    expect(screen.getByText('البنك: الراجحي')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'إنهاء' }));
    expect(await screen.findByText('انتهت الجلسة. اللوحات محفوظة في سجل التشييك.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'بدء التشييك المباشر' })).toBeOnTheScreen();
  });

  it('ends the session when the panel goes away (sign-out)', async () => {
    server();
    const hub = fakeHub();
    const deps = liveDeps(hub);
    const view = await renderSignedIn(<LiveCheckPanel deps={deps} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'بدء التشييك المباشر' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: 'بدء التشييك المباشر' }));
    await screen.findByText('يستمع الآن — جلسة 1');
    await act(async () => view.unmount());
    await waitFor(() => expect(hub.hub.stop).toHaveBeenCalled());
    expect(deps.background.stop).toHaveBeenCalled();
    expect(deps.stopWatch).toHaveBeenCalled();
  });

  it("shows why a start failed", async () => {
    server();
    const hub = fakeHub({ answerStart: false });
    await renderSignedIn(<LiveCheckPanel deps={liveDeps(hub)} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'بدء التشييك المباشر' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: 'بدء التشييك المباشر' }));
    await act(() => hub.emit('Error', { message: 'تعذّر بدء جلسة التشييك.' }));
    expect(await screen.findByText('تعذّر بدء جلسة التشييك.')).toBeOnTheScreen();
  });

  it('keeps the last plates after the app restarts, switches to the table, and clears only after confirming', async () => {
    useLiveStore.setState({ plates: [plate(1), plate(2, true)], session: { id: 's1', displayName: 'جلسة قديمة' } });
    server();
    await renderSignedIn(<LiveCheckPanel deps={liveDeps(fakeHub())} />);
    expect(await screen.findByText('اللوحات (2)')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'جدول' }));
    expect(screen.getByLabelText('صف س ص ع 99')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'تفريغ شاشة الرصد' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تفريغ' }));
    expect(useLiveStore.getState().plates).toEqual([]);
  });

  it('tells the user when the AI service drops, keeping the plates', async () => {
    server();
    const hub = fakeHub();
    await renderSignedIn(<LiveCheckPanel deps={liveDeps(hub)} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'بدء التشييك المباشر' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('button', { name: 'بدء التشييك المباشر' }));
    await screen.findByText('يستمع الآن — جلسة 1');
    await act(async () => {
      hub.emit('PlateChecked', plate(1));
      hub.emit('AiDisconnected', { message: 'x' });
    });
    expect(await screen.findByText(LIVE_MESSAGES.aiDisconnected)).toBeOnTheScreen();
    expect(screen.getByText('اللوحات (1)')).toBeOnTheScreen();
  });
});
