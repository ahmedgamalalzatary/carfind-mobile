import { fireEvent, render, screen } from '@testing-library/react-native';

import { MESSAGES } from '@/api/errors';
import { pingServer, ServerStatus } from '@/features/foundation/ServerStatus';
import { ThemeProvider } from '@/theme';

import { fail, mockFetch, requestOf } from '../../../utils/api';

describe('ServerStatus', () => {
  it('shows the server this build talks to', async () => {
    await render(
      <ThemeProvider>
        <ServerStatus read={() => ({ origin: 'https://api.example.com', apiBaseUrl: '', hubsBaseUrl: '' })} />
      </ThemeProvider>,
    );
    expect(screen.getByText('https://api.example.com')).toBeOnTheScreen();
  });

  it('explains a build without a server address instead of crashing', async () => {
    await render(
      <ThemeProvider>
        <ServerStatus
          read={() => {
            throw new Error('EXPO_PUBLIC_API_URL is not set');
          }}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText('هذه النسخة بلا عنوان خادم. أعد بناءها مع EXPO_PUBLIC_API_URL.')).toBeOnTheScreen();
  });

  it('checks the connection on request and shows the Arabic result', async () => {
    const ping = jest.fn(async () => {
      throw Object.assign(new Error('x'), { message: 'لا يوجد اتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.' });
    });
    await render(
      <ThemeProvider>
        <ServerStatus read={() => ({ origin: 'https://a.b', apiBaseUrl: '', hubsBaseUrl: '' })} ping={ping} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'فحص الاتصال' }));
    expect(ping).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('لا يوجد اتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.')).toBeOnTheScreen();
  });

  it('says when the server answers', async () => {
    await render(
      <ThemeProvider>
        <ServerStatus read={() => ({ origin: 'https://a.b', apiBaseUrl: '', hubsBaseUrl: '' })} ping={async () => undefined} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'فحص الاتصال' }));
    expect(await screen.findByText('الخادم يرد.')).toBeOnTheScreen();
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
