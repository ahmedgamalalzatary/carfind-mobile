import { getApps } from '@react-native-firebase/app';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { Linking, Vibration } from 'react-native';

import { SettingsSheet } from '@/features/settings/SettingsSheet';
import { alerts } from '@/lib/alerts';
import { useSettings } from '@/stores/settings';

import { fail, ok, requestOf, routeFetch } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn(async () => true),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));
jest.mock('@/lib/alerts', () => ({ alerts: { wanted: jest.fn(async () => undefined), stop: jest.fn() }, VIBRATION: { strong: [0, 700] }, WANTED_MAX_MS: 8000 }));

/** Any reply, even a refusal, means the server is up. */
const SERVER_UP = { 'GET /auth/me': () => fail(401, 'Unauthorized') };

const show = (onClose = jest.fn()) => renderWithProviders(<SettingsSheet onClose={onClose} />);

beforeEach(async () => {
  await signedInAs('User');
  useSettings.setState({ themePreference: 'system', pushEnabled: true, pushToken: null });
  routeFetch(SERVER_UP);
});

describe('SettingsSheet', () => {
  it('switches the look, or follows the phone', async () => {
    await show();
    await fireEvent(screen.getByRole('switch', { name: 'الوضع الداكن' }), 'valueChange', true);
    expect(useSettings.getState().themePreference).toBe('dark');
    await fireEvent(screen.getByRole('switch', { name: 'حسب وضع الهاتف' }), 'valueChange', true);
    expect(useSettings.getState().themePreference).toBe('system');
  });

  it('tests the alert sound and the vibration', async () => {
    const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
    await show();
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
    await show();
    expect(await screen.findByText('خدمة الموقع مغلقة في الهاتف')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'فتح إعدادات الموقع' }));
    expect(open).toHaveBeenCalled();
  });

  it('says push is unavailable in a build without Firebase', async () => {
    await show();
    expect(screen.getByText('الإشعارات غير متاحة في هذه النسخة من التطبيق.')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'الإشعارات' })).toBeDisabled();
  });

  it('turns push off (removing the token) and on again', async () => {
    jest.mocked(getApps).mockReturnValue([{}] as never);
    const fetchMock = routeFetch({
      ...SERVER_UP,
      'POST /Notifications/device-token': () => ok(true),
      'POST /Notifications/device-token/remove': () => ok(true),
    });
    useSettings.setState({ pushToken: 'fcm-1' });
    await show();
    await fireEvent(screen.getByRole('switch', { name: 'الإشعارات' }), 'valueChange', false);
    await waitFor(() => expect(useSettings.getState().pushEnabled).toBe(false));
    const calls = () => fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i));
    expect(calls().find((r) => r.path === '/Notifications/device-token/remove')!.body).toEqual({ token: 'fcm-1' });

    await fireEvent(screen.getByRole('switch', { name: 'الإشعارات' }), 'valueChange', true);
    await waitFor(() => expect(useSettings.getState().pushEnabled).toBe(true));
    expect(calls().find((r) => r.path === '/Notifications/device-token')!.body).toEqual({ token: 'fcm-token' });
    jest.mocked(getApps).mockReturnValue([]);
  });

  it('shows the app info, asks the server, and opens the guide', async () => {
    const onClose = jest.fn();
    await show(onClose);
    expect(screen.getByText('1.0.0 (1)')).toBeOnTheScreen();
    expect(screen.getByText('أحمد علي')).toBeOnTheScreen();
    expect(await screen.findByText('متصل')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'دليل استخدام المنظومة والإرشادات' }));
    expect(onClose).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/guidelines');
  });
});
