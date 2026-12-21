import { useNetInfo } from '@react-native-community/netinfo';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { ConnectionWatcher, isOffline, OfflineBanner } from '@/features/network/network';
import { OFFLINE_GRACE_MS, OFFLINE_TIPS, OfflineGate } from '@/features/network/OfflineScreen';
import { useRecorderStore } from '@/features/recording/store';

import { renderWithProviders } from '../../../utils/render';

const net = (isConnected: boolean | null, isInternetReachable: boolean | null) =>
  jest.mocked(useNetInfo).mockReturnValue({ isConnected, isInternetReachable } as ReturnType<typeof useNetInfo>);

describe('isOffline', () => {
  it('needs a clear no', () => {
    expect(isOffline({ isConnected: false, isInternetReachable: null })).toBe(true);
    expect(isOffline({ isConnected: true, isInternetReachable: false })).toBe(true);
    expect(isOffline({ isConnected: null, isInternetReachable: null })).toBe(false);
    expect(isOffline({ isConnected: true, isInternetReachable: true })).toBe(false);
  });
});

describe('OfflineBanner', () => {
  it('says so with a retry while offline', async () => {
    net(false, false);
    await renderWithProviders(<OfflineBanner />);
    expect(screen.getByText('لا يوجد اتصال بالإنترنت.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeOnTheScreen();
  });

  it('is gone while online', async () => {
    net(true, true);
    await renderWithProviders(<OfflineBanner />);
    expect(screen.queryByText('لا يوجد اتصال بالإنترنت.')).toBeNull();
  });
});

describe('OfflineGate', () => {
  const PAGE = 'لا يوجد اتصال بالإنترنت';
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    useRecorderStore.getState().reset();
  });
  const wait = () => act(() => jest.advanceTimersByTime(OFFLINE_GRACE_MS));

  it('shows the page with tips only after a few seconds, and lets the user go on', async () => {
    net(false, false);
    await renderWithProviders(<OfflineGate />);
    expect(screen.queryByText(PAGE)).toBeNull();
    await wait();
    expect(screen.getByText(PAGE)).toBeOnTheScreen();
    for (const tip of OFFLINE_TIPS) expect(screen.getByText(tip.text)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'المتابعة بدون اتصال' }));
    expect(screen.queryByText(PAGE)).toBeNull();
  });

  it('never covers a running recording', async () => {
    net(false, false);
    useRecorderStore.setState({ status: 'recording' });
    await renderWithProviders(<OfflineGate />);
    await wait();
    expect(screen.queryByText(PAGE)).toBeNull();
  });
});

describe('ConnectionWatcher', () => {
  it('says when the connection comes back, not before', async () => {
    net(false, false);
    const { rerender } = await renderWithProviders(<ConnectionWatcher />);
    expect(screen.queryByText('عاد الاتصال بالإنترنت.')).toBeNull();
    net(true, true);
    await rerender(<ConnectionWatcher />);
    expect(await screen.findByText('عاد الاتصال بالإنترنت.')).toBeOnTheScreen();
  });
});
