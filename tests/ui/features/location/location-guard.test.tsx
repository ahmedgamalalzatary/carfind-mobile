import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Linking, Platform, Text } from 'react-native';

import { Button } from '@/components/ui';
import { LocationGuardProvider, useLocationGuard } from '@/features/location/LocationGuard';
import { getFreshFix, LOCATION_MESSAGES, LocationError, type Fix } from '@/lib/location';

import { renderWithProviders } from '../../../utils/render';

jest.mock('@/lib/location', () => ({
  ...jest.requireActual('@/lib/location'),
  getFreshFix: jest.fn(),
}));
jest.mock('expo-location', () => ({ enableNetworkProviderAsync: jest.fn(async () => undefined) }));

const fix: Fix = { latitude: 24.7, longitude: 46.7, accuracy: 8, timestamp: 1 };

function Probe() {
  const getFix = useLocationGuard();
  const [result, setResult] = useState('لا شيء');
  return (
    <>
      <Button label="خذ الموقع" onPress={() => void getFix().then((f) => setResult(f ? `${f.latitude},${f.longitude}` : 'بلا موقع'))} />
      <Text>{result}</Text>
    </>
  );
}

const renderProbe = () =>
  renderWithProviders(
    <LocationGuardProvider>
      <Probe />
    </LocationGuardProvider>,
  );

beforeEach(() => jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined));

describe('LocationGuard', () => {
  it('returns the fix', async () => {
    jest.mocked(getFreshFix).mockResolvedValue(fix);
    await renderProbe();
    await fireEvent.press(screen.getByRole('button', { name: 'خذ الموقع' }));
    expect(await screen.findByText('24.7,46.7')).toBeOnTheScreen();
  });

  it('shows progress with the accuracy while waiting', async () => {
    jest.mocked(getFreshFix).mockImplementation(async (opts) => {
      opts?.onProgress?.(37.4);
      return new Promise<Fix>(() => undefined);
    });
    await renderProbe();
    await fireEvent.press(screen.getByRole('button', { name: 'خذ الموقع' }));
    expect(await screen.findByText('الدقة الحالية ± 37 م')).toBeOnTheScreen();
  });

  it('asks to turn location on (Android shows its own switch), then tries again', async () => {
    Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
    jest.mocked(getFreshFix).mockRejectedValueOnce(new LocationError('servicesOff')).mockResolvedValueOnce(fix);
    await renderProbe();
    await fireEvent.press(screen.getByRole('button', { name: 'خذ الموقع' }));
    expect(await screen.findByText(LOCATION_MESSAGES.servicesOff)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'تشغيل' }));
    expect(await screen.findByText('24.7,46.7')).toBeOnTheScreen();
    expect(Location.enableNetworkProviderAsync).toHaveBeenCalled();
  });

  it('sends a blocked permission to the settings', async () => {
    jest.mocked(getFreshFix).mockRejectedValue(new LocationError('blocked'));
    await renderProbe();
    await fireEvent.press(screen.getByRole('button', { name: 'خذ الموقع' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'فتح الإعدادات' }));
    await waitFor(() => expect(Linking.openSettings).toHaveBeenCalled());
    expect(await screen.findByText('بلا موقع')).toBeOnTheScreen();
  });

  it('gives up when the user closes the dialog', async () => {
    jest.mocked(getFreshFix).mockRejectedValue(new LocationError('noFix'));
    await renderProbe();
    await fireEvent.press(screen.getByRole('button', { name: 'خذ الموقع' }));
    expect(await screen.findByText(LOCATION_MESSAGES.noFix)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));
    expect(await screen.findByText('بلا موقع')).toBeOnTheScreen();
  });

  it('shares one acquisition between callers asking at the same time', async () => {
    jest.mocked(getFreshFix).mockClear();
    jest.mocked(getFreshFix).mockResolvedValue(fix);
    function Twice() {
      const getFix = useLocationGuard();
      const [results, setResults] = useState('');
      return (
        <>
          <Button
            label="مرتين"
            onPress={() =>
              void Promise.all([getFix(), getFix()]).then((both) => setResults(both.map((f) => f?.latitude).join('|')))
            }
          />
          <Text>{results}</Text>
        </>
      );
    }
    await renderWithProviders(
      <LocationGuardProvider>
        <Twice />
      </LocationGuardProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'مرتين' }));
    expect(await screen.findByText('24.7|24.7')).toBeOnTheScreen();
    expect(getFreshFix).toHaveBeenCalledTimes(1);
  });
});
