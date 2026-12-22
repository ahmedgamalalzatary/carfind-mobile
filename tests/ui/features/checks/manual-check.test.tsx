import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ManualCheckCard, NO_ACTIVE_REFERENCE } from '@/features/checks/ManualCheckCard';
import type { GpsState } from '@/features/live/hooks';
import { useLiveStore } from '@/features/live/store';
import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { alerts } from '@/lib/alerts';
import { getFreshFix } from '@/lib/location';

import { ok, requestOf, routeFetch } from '../../../utils/api';
import { checkFile, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('@/lib/location', () => ({ ...jest.requireActual('@/lib/location'), getFreshFix: jest.fn() }));
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), clean: jest.fn(), stop: jest.fn() } }));

const fix = { latitude: 24.71, longitude: 46.67, accuracy: 6, timestamp: 1 };

const result = (isMatched: boolean) => ({
  sessionId: 's1',
  displayName: 'تشييك',
  plate: {
    id: 5,
    normalizedPlate: 'ابج1234',
    vehicleType: 'كامري',
    isMatched,
    locationLink: 'https://maps.google.com/?q=24.71,46.67',
    checkedAt: '2026-12-05T09:00:00',
    bankName: isMatched ? 'الراجحي' : null,
    vehicleTypeInCheckFile: isMatched ? 'كامري 2020' : null,
  },
});

function server(opts: { files?: unknown[]; matched?: boolean } = {}) {
  return routeFetch({
    'GET /check-files': () => ok(opts.files ?? [checkFile()]),
    'POST /check-sessions/manual-check': () => ok(result(opts.matched ?? false)),
  });
}

const info = { recorderName: 'خالد', district: 'الملز', street: '', excelSheetName: '' };
const turnOn = jest.fn(async () => undefined);

const renderCard = (gps: GpsState = 'ready') =>
  renderSignedIn(
    <LocationGuardProvider>
      <ManualCheckCard open onToggle={jest.fn()} info={info} gps={{ state: gps, fix: turnOn }} />
    </LocationGuardProvider>,
  );

beforeEach(async () => {
  await signedInAs('User');
  jest.mocked(getFreshFix).mockResolvedValue(fix);
  useLiveStore.getState().clearPlates();
});

async function check(plate: string) {
  await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), plate);
  await fireEvent.press(screen.getByRole('button', { name: 'تشييك' }));
}

describe('ManualCheckCard', () => {
  it('is locked while the GPS is off, with a button to turn it on', async () => {
    server();
    await renderCard('servicesOff');
    expect(screen.getByRole('button', { name: 'تشييك' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'تشغيل الموقع' }));
    expect(turnOn).toHaveBeenCalled();
  });

  it('blocks the check when no check file is active', async () => {
    const fetchMock = server({ files: [checkFile({ isActive: false })] });
    await renderCard();
    expect(await screen.findByText(NO_ACTIVE_REFERENCE)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'تشييك' })).toBeDisabled();
    expect(fetchMock.mock.calls.some(([url]) => url.includes('manual-check'))).toBe(false);
  });

  it('asks for a readable plate before taking the location', async () => {
    server();
    await renderCard();
    await check('ابج');
    expect(screen.getByText('أدخل أرقام اللوحة.')).toBeOnTheScreen();
    expect(getFreshFix).not.toHaveBeenCalled();
  });

  it('sends the compact plate with the fix, and alerts loudly for a wanted plate', async () => {
    const fetchMock = server({ matched: true });
    await renderCard();
    // The seventh box checks by itself.
    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'أ ب ج ١٢٣٤');

    await waitFor(() => expect(alerts.wanted).toHaveBeenCalled());
    expect(useLiveStore.getState().wanted).toEqual([expect.objectContaining({ bankName: 'الراجحي', sessionId: 's1', district: 'الملز', street: null })]);
    const call = fetchMock.mock.calls.findIndex(([url]) => url.includes('manual-check'));
    expect(requestOf(fetchMock, call).body).toMatchObject({ plateNumber: 'ابج1234', recorderName: 'خالد', district: 'الملز', latitude: 24.71, longitude: 46.67 });
  });

  it('gives a light buzz for a clean plate', async () => {
    server({ matched: false });
    await renderCard();
    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'ابج1234');
    expect(await screen.findByText('ا ب ج 1234: سليمة، غير مطلوبة.')).toBeOnTheScreen();
    expect(useLiveStore.getState().plates).toHaveLength(1);
    expect(alerts.clean).toHaveBeenCalled();
    expect(alerts.wanted).not.toHaveBeenCalled();
  });

  it('sends nothing when the location is not available', async () => {
    const fetchMock = server();
    jest.mocked(getFreshFix).mockRejectedValue(Object.assign(new Error('x'), { reason: 'cancelled' }));
    await renderCard();
    await fireEvent.changeText(screen.getByLabelText('حروف اللوحة'), 'ابج1234');
    await waitFor(() => expect(getFreshFix).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some(([url]) => url.includes('manual-check'))).toBe(false);
  });
});
