import { fireEvent, render, screen } from '@testing-library/react-native';

import { MESSAGES } from '@/api/errors';
import { pingServer, ServerStatus } from '@/features/foundation/ServerStatus';
import { ThemeProvider } from '@/theme';

import { fail, mockFetch, requestOf } from '../../../utils/api';

const read = () => ({ origin: 'https://a.b', apiBaseUrl: '', hubsBaseUrl: '' });

describe('ServerStatus', () => {
  it('explains a build without a server address instead of crashing', async () => {
    const ping = jest.fn(async () => undefined);
    await render(
      <ThemeProvider>
        <ServerStatus
          read={() => {
            throw new Error('EXPO_PUBLIC_API_URL is not set');
          }}
          ping={ping}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText('هذه النسخة بلا عنوان خادم. أعد بناءها مع EXPO_PUBLIC_API_URL.')).toBeOnTheScreen();
    expect(ping).not.toHaveBeenCalled();
  });

  it('says why the server cannot be reached, and asks again on request', async () => {
    const ping = jest.fn<Promise<void>, []>().mockRejectedValueOnce(new Error(MESSAGES.offline)).mockResolvedValue(undefined);
    await render(
      <ThemeProvider>
        <ServerStatus read={read} ping={ping} />
      </ThemeProvider>,
    );
    expect(await screen.findByText(MESSAGES.offline)).toBeOnTheScreen();
    expect(screen.getByText('غير متصل')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إعادة الفحص' }));
    expect(await screen.findByText('متصل')).toBeOnTheScreen();
    expect(ping).toHaveBeenCalledTimes(2);
  });
});

describe('pingServer', () => {
  it('counts any HTTP reply, even 401, as the server being up', async () => {
    const fetchMock = mockFetch().mockResolvedValue(fail(401, 'Unauthorized'));
    await expect(pingServer()).resolves.toBeUndefined();
    expect(requestOf(fetchMock).headers.get('authorization')).toBeNull();
  });

  it('reports no internet when nothing answers', async () => {
    mockFetch().mockRejectedValue(new TypeError('Network request failed'));
    await expect(pingServer()).rejects.toMatchObject({ kind: 'network', message: MESSAGES.offline });
  });
});
