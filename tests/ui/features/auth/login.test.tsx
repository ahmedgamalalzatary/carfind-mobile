import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { AUTH_MESSAGES, deviceResetRequest } from '@/features/auth/errors';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';

import { fail, jsonResponse, mockFetch, ok, requestOf } from '../../../utils/api';
import { loginReply, resetSession } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

beforeEach(() => {
  resetSession();
  useSession.setState({ status: 'signedOut' });
  useSettings.setState({ rememberedEmail: null, savedAccounts: [] });
});

async function fillAndSubmit(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), email);
  await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'دخول النظام' }));
}

describe('LoginScreen', () => {
  it('shows the app name and tagline', async () => {
    await renderWithProviders(<LoginScreen />);
    expect(screen.getByRole('header', { name: 'كارفايند' })).toBeOnTheScreen();
    expect(screen.getByText('تسجيل • تشييك • موقع • فرز')).toBeOnTheScreen();
  });

  it('asks for both fields before sending anything', async () => {
    const fetchMock = mockFetch();
    await renderWithProviders(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'دخول النظام' }));
    expect(screen.getByText('يرجى إدخال البريد الإلكتروني')).toBeOnTheScreen();
    expect(screen.getByText('يرجى إدخال كلمة المرور')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('catches a mistyped email', async () => {
    const fetchMock = mockFetch();
    await renderWithProviders(<LoginScreen />);
    await fillAndSubmit('ahmed.example.com', 'secret');
    expect(screen.getByText('البريد الإلكتروني غير صحيح')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('signs in with the device id, welcomes the user and remembers only the email', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(loginReply('Admin', 'سارة محمود')));
    await renderWithProviders(<LoginScreen />);
    await fillAndSubmit('sara@example.com', 'secret-pass');

    expect(await screen.findByText('مرحباً بك يا سارة محمود (مشرف)')).toBeOnTheScreen();
    expect(requestOf(fetchMock).body).toMatchObject({
      email: 'sara@example.com',
      password: 'secret-pass',
      deviceId: expect.stringMatching(/^(android|ios)-/),
    });
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', session: { user: { role: 'Admin' } } });
    expect(useSettings.getState().rememberedEmail).toBe('sara@example.com');
    expect(JSON.stringify(useSettings.getState())).not.toContain('secret-pass');
  });

  it('forgets the email when "remember me" is off', async () => {
    useSettings.setState({ rememberedEmail: 'old@example.com', savedAccounts: [{ email: 'new@example.com', name: 'سارة' }] });
    mockFetch().mockResolvedValue(ok(loginReply()));
    await renderWithProviders(<LoginScreen />);
    expect(screen.getByLabelText('البريد الإلكتروني')).toHaveDisplayValue('old@example.com');

    await fireEvent.press(screen.getByRole('checkbox', { name: /^تذكر الحساب/ }));
    await fillAndSubmit('new@example.com', 'secret');
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'));
    expect(useSettings.getState().rememberedEmail).toBeNull();
    expect(useSettings.getState().savedAccounts).toEqual([]);
  });

  it('fills the email from a saved account, and takes an account off the list', async () => {
    useSettings.setState({ savedAccounts: [{ email: 'sara@example.com', name: 'سارة' }, { email: 'omar@example.com', name: 'عمر' }] });
    await renderWithProviders(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'عمر' }));
    expect(screen.getByLabelText('البريد الإلكتروني')).toHaveDisplayValue('omar@example.com');

    await fireEvent.press(screen.getByRole('button', { name: 'إزالة سارة من الحسابات المحفوظة' }));
    expect(screen.queryByRole('button', { name: 'سارة' })).toBeNull();
    expect(useSettings.getState().savedAccounts).toEqual([{ email: 'omar@example.com', name: 'عمر' }]);
  });

  it('shows wrong credentials as such', async () => {
    mockFetch().mockResolvedValue(
      jsonResponse(200, { success: false, message: 'Email or password is not correct', data: null, statusCode: 400 }),
    );
    await renderWithProviders(<LoginScreen />);
    await fillAndSubmit('a@example.com', 'wrong');
    expect(await screen.findByText(AUTH_MESSAGES.wrongCredentials)).toBeOnTheScreen();
    expect(useSession.getState().status).toBe('signedOut');
  });

  it('shows a disabled account as such', async () => {
    mockFetch().mockResolvedValue(fail(403, 'الحساب موقوف. تواصل مع الأدمن.'));
    await renderWithProviders(<LoginScreen />);
    await fillAndSubmit('a@example.com', 'secret');
    expect(await screen.findByText(AUTH_MESSAGES.disabled)).toBeOnTheScreen();
  });

  it('explains a phone-bound account and copies a ready request for the admin', async () => {
    mockFetch().mockResolvedValue(fail(403, 'الحساب ده مربوط بجهاز تاني. اطلب من الأدمن يفك ارتباط الجهاز.'));
    await renderWithProviders(<LoginScreen />);
    await fillAndSubmit('a@example.com', 'secret');

    expect(await screen.findByText('الحساب مربوط بجهاز آخر')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'نسخ رسالة للمسؤول' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(deviceResetRequest('a@example.com'));
    expect(await screen.findByText('تم نسخ الرسالة')).toBeOnTheScreen();
  });

  it('shows why the user was sent back to login', async () => {
    useSession.setState({ notice: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
    await renderWithProviders(<LoginScreen />);
    expect(screen.getByText('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.')).toBeOnTheScreen();
  });

  it('blocks a second press while signing in', async () => {
    const fetchMock = mockFetch().mockImplementation(() => new Promise(() => undefined));
    await renderWithProviders(<LoginScreen />);
    await fillAndSubmit('a@example.com', 'secret');
    await waitFor(() => expect(screen.getByRole('button', { name: 'دخول النظام' })).toBeBusy());
    await fireEvent.press(screen.getByRole('button', { name: 'دخول النظام' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
