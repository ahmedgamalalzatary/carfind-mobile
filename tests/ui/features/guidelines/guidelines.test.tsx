import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { filterGuides, GUIDES } from '@/features/guidelines/content';
import { GuidelinesScreen } from '@/features/guidelines/GuidelinesScreen';

import { signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

describe('guides', () => {
  it('has topics for every audience, and filters by audience and words', () => {
    expect(filterGuides(GUIDES, 'User', '').length).toBeGreaterThanOrEqual(6);
    expect(filterGuides(GUIDES, 'Admin', '').length).toBeGreaterThanOrEqual(5);
    expect(filterGuides(GUIDES, 'SuperAdmin', '').length).toBeGreaterThanOrEqual(5);
    expect(filterGuides(GUIDES, 'all', 'Autostart').map((g) => g.id)).toEqual(['battery']);
  });
});

describe('GuidelinesScreen', () => {
  it("opens on the user's own audience, expands a topic, and searches", async () => {
    await signedInAs('Admin');
    await renderWithProviders(<GuidelinesScreen />);
    expect(screen.getByRole('radio', { name: 'المشرف' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'إدارة أعضاء الفريق' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'التشييك المباشر' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'خريطة مواقع الأعضاء' }));
    expect(screen.getByText(/لا يُتتبع أحد/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('radio', { name: 'الكل' }));
    await fireEvent.changeText(screen.getByPlaceholderText('ابحث في الإرشادات'), 'البطارية');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'إدارة أعضاء الفريق' })).toBeNull());
    expect(screen.getByRole('button', { name: 'إعدادات البطارية حتى لا يوقف الهاتف التطبيق' })).toBeOnTheScreen();
    expect(screen.getByText('لأي مساعدة تواصل مع مشرف مجموعتك أو مع إدارة النظام.')).toBeOnTheScreen();
  });

  it('expands and collapses every topic', async () => {
    await signedInAs('User');
    await renderWithProviders(<GuidelinesScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'فتح الكل' }));
    expect(screen.getByText(/اختر «غير مقيّد»/)).toBeOnTheScreen();
    expect(screen.getByText(/المكالمة توقف التسجيل/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق الكل' }));
    expect(screen.queryByText(/اختر «غير مقيّد»/)).toBeNull();
  });
});
