import { fireEvent, screen } from '@testing-library/react-native';

import { ChangePasswordPopup } from '@/features/auth/ChangePasswordPopup';

import { fail, mockFetch, ok, requestOf } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

beforeEach(() => signedInAs('User'));

async function fill(current: string, next: string, confirm: string) {
  await fireEvent.changeText(screen.getByLabelText('كلمة المرور الحالية'), current);
  await fireEvent.changeText(screen.getByLabelText('كلمة المرور الجديدة'), next);
  await fireEvent.changeText(screen.getByLabelText('تأكيد كلمة المرور الجديدة'), confirm);
  await fireEvent.press(screen.getByRole('button', { name: 'تحديث كلمة المرور' }));
}

describe('ChangePasswordPopup', () => {
  it('checks the fields before sending', async () => {
    const fetchMock = mockFetch();
    await renderWithProviders(<ChangePasswordPopup onClose={jest.fn()} />);
    await fill('', 'short', 'other');
    expect(screen.getByText('يرجى إدخال كلمة المرور الحالية')).toBeOnTheScreen();
    expect(screen.getByText('كلمة المرور يجب ألا تقل عن 8 أحرف')).toBeOnTheScreen();
    expect(screen.getByText('كلمتا المرور غير متطابقتين')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a new password equal to the current one', async () => {
    const fetchMock = mockFetch();
    await renderWithProviders(<ChangePasswordPopup onClose={jest.fn()} />);
    await fill('same-pass-1', 'same-pass-1', 'same-pass-1');
    expect(screen.getByText('اختر كلمة مرور مختلفة عن الحالية')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves, confirms and closes', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(true, 'تم تغيير الباسورد.'));
    const onClose = jest.fn();
    await renderWithProviders(<ChangePasswordPopup onClose={onClose} />);
    await fill('old-pass-1', 'new-pass-1', 'new-pass-1');

    expect(await screen.findByText('تم تغيير كلمة المرور بنجاح')).toBeOnTheScreen();
    expect(requestOf(fetchMock)).toMatchObject({
      path: '/Auth/change-password',
      body: { currentPassword: 'old-pass-1', newPassword: 'new-pass-1' },
    });
    expect(requestOf(fetchMock).headers.get('Authorization')).toBe('Bearer access-0');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the server refusal and stays', async () => {
    mockFetch().mockResolvedValue(fail(400, 'الباسورد الحالي غلط.'));
    const onClose = jest.fn();
    await renderWithProviders(<ChangePasswordPopup onClose={onClose} />);
    await fill('wrong-pass', 'new-pass-1', 'new-pass-1');
    expect(await screen.findByText('كلمة المرور الحالية غير صحيحة.')).toBeOnTheScreen();
    expect(onClose).not.toHaveBeenCalled();
  });
});
