import { getApps } from '@react-native-firebase/app';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { Linking, Vibration } from 'react-native';

import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { alerts } from '@/lib/alerts';
import { useSettings } from '@/stores/settings';

import { ok, requestOf, routeFetch } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(async () => true),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), stop: jest.fn() }, VIBRATION: { strong: [0, 700] } }));

beforeEach(async () => {
  await signedInAs('User');
  useSettings.setState({ themePreference: 'system', pushEnabled: true, pushToken: null });
});

describe('SettingsScreen', () => {
  it('switches the theme', async () => {
    await renderWithProviders(<SettingsScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'داكن' }));
    expect(useSettings.getState().themePreference).toBe('dark');
  });

  it('tests the alert sound and the vibration', async () => {
    const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
    await renderWithProviders(<SettingsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'تجربة صوت التنبيه' }));
    expect(alerts.wanted).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'إيقاف التنبيه' }));
    expect(alerts.stop).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'تجربة الاهتزاز' }));
    expect(vibrate).toHaveBeenCalled();
  });

  it('shows the GPS state and opens the phone settings', async () => {
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValueOnce(false);
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderWithProviders(<SettingsScreen />);
    expect(await screen.findByText('خدمة الموقع مغلقة في الهاتف')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'فتح إعدادات الهاتف' }));
    expect(open).toHaveBeenCalled();
  });

  it('says push is unavailable in a build without Firebase', async () => {
    await renderWithProviders(<SettingsScreen />);
    expect(screen.getByText('الإشعارات غير متاحة في هذه النسخة من التطبيق.')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'الإشعارات' })).toBeDisabled();
  });

  it('turns push off (removing the token) and on again', async () => {
    jest.mocked(getApps).mockReturnValue([{}] as never);
    const fetchMock = routeFetch({
      'POST /Notifications/device-token': () => ok(true),
      'POST /Notifications/device-token/remove': () => ok(true),
    });
    useSettings.setState({ pushToken: 'fcm-1' });
    await renderWithProviders(<SettingsScreen />);
    await fireEvent(screen.getByRole('switch', { name: 'الإشعارات' }), 'valueChange', false);
    await waitFor(() => expect(useSettings.getState().pushEnabled).toBe(false));
    const calls = () => fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i));
    expect(calls().find((r) => r.path === '/Notifications/device-token/remove')!.body).toEqual({ token: 'fcm-1' });

    await fireEvent(screen.getByRole('switch', { name: 'الإشعارات' }), 'valueChange', true);
    await waitFor(() => expect(useSettings.getState().pushEnabled).toBe(true));
    expect(calls().find((r) => r.path === '/Notifications/device-token')!.body).toEqual({ token: 'fcm-token' });
    jest.mocked(getApps).mockReturnValue([]);
  });

  it('shows the app info and opens the guidelines', async () => {
    await renderWithProviders(<SettingsScreen />);
    expect(screen.getByText('1.0.0 (1)')).toBeOnTheScreen();
    expect(screen.getByText('أحمد علي')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'الإرشادات' }));
    expect(router.push).toHaveBeenCalledWith('/guidelines');
  });
});
