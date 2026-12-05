import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import * as RN from 'react-native';

import { Button } from '@/components/ui';
import { useSettings } from '@/stores/settings';
import { ThemeProvider, useTheme } from '@/theme';

function Probe() {
  const { scheme } = useTheme();
  const setThemePreference = useSettings((s) => s.setThemePreference);
  return (
    <>
      <Text>{`scheme:${scheme}`}</Text>
      <Button label="داكن" onPress={() => setThemePreference('dark')} />
      <Button label="فاتح" onPress={() => setThemePreference('light')} />
      <Button label="النظام" onPress={() => setThemePreference('system')} />
    </>
  );
}

describe('theme', () => {
  beforeEach(async () => {
    await act(async () => useSettings.setState({ themePreference: 'system' }));
  });

  it('follows the phone when set to system', async () => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
    await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('scheme:dark')).toBeOnTheScreen();
  });

  it('uses the chosen theme over the phone setting', async () => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
    await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'فاتح' }));
    expect(screen.getByText('scheme:light')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'النظام' }));
    expect(screen.getByText('scheme:dark')).toBeOnTheScreen();
  });

  it('falls back to light when the phone gives no preference', async () => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue(null);
    await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('scheme:light')).toBeOnTheScreen();
  });

  it('remembers the choice for the next start', async () => {
    await act(async () => useSettings.getState().setThemePreference('dark'));
    expect(useSettings.getState().themePreference).toBe('dark');
    expect(useSettings.persist.getOptions().name).toBe('settings');
  });
});
