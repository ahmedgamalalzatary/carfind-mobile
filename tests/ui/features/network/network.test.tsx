import { useNetInfo } from '@react-native-community/netinfo';
import { screen } from '@testing-library/react-native';

import { ConnectionWatcher, isOffline, OFFLINE_TIPS, OfflineBanner } from '@/features/network/network';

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
  it('shows tips and a retry while offline', async () => {
    net(false, false);
    await renderWithProviders(<OfflineBanner />);
    expect(screen.getByText('لا يوجد اتصال بالإنترنت.')).toBeOnTheScreen();
    for (const tip of OFFLINE_TIPS) expect(screen.getByText(`• ${tip}`)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeOnTheScreen();
  });

  it('is gone while online', async () => {
    net(true, true);
    await renderWithProviders(<OfflineBanner />);
    expect(screen.queryByText('لا يوجد اتصال بالإنترنت.')).toBeNull();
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
