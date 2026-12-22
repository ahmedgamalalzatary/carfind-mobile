import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { filterGuides, guideFilters, guidesFor, SECTIONS } from '@/features/guidelines/content';
import { GuidelinesScreen } from '@/features/guidelines/GuidelinesScreen';
import { DrawerProvider } from '@/features/shell/Drawer';

import { signedInAs } from '../../../utils/auth';
import { renderWithProviders } from '../../../utils/render';

const show = () =>
  renderWithProviders(
    <DrawerProvider>
      <GuidelinesScreen />
    </DrawerProvider>,
  );

describe('guides', () => {
  const audiences = (role: 'User' | 'Admin' | 'SuperAdmin') => [...new Set(guidesFor(role).map((g) => g.audience))];

  it("gives each role its own topics first, then those of the work under it", () => {
    expect(audiences('User')).toEqual(['User']);
    expect(audiences('Admin')).toEqual(['Admin', 'User']);
    expect(audiences('SuperAdmin')).toEqual(['SuperAdmin', 'Admin', 'User']);
  });

  it('offers the sections only when there is more than one, then the categories, each once', () => {
    const user = guideFilters(guidesFor('User'));
    expect(user).not.toContain(SECTIONS.User);
    expect(new Set(user).size).toBe(user.length);
    expect(guideFilters(guidesFor('Admin')).slice(0, 2)).toEqual([SECTIONS.Admin, SECTIONS.User]);
  });

  it('filters by section, by category and by words', () => {
    const all = guidesFor('SuperAdmin');
    expect(filterGuides(all, null, '')).toEqual(all);
    expect(filterGuides(all, SECTIONS.Admin, '').every((g) => g.audience === 'Admin')).toBe(true);
    expect(filterGuides(all, 'الأداء والبطارية', '').map((g) => g.id)).toEqual(['battery']);
    expect(filterGuides(all, null, ' autostart ').map((g) => g.id)).toEqual(['battery']);
    expect(filterGuides(all, SECTIONS.Admin, 'Autostart')).toEqual([]);
  });
});

describe('GuidelinesScreen', () => {
  it('opens a topic, and narrows the list to a section', async () => {
    await signedInAs('Admin');
    await show();
    expect(screen.getByText('دليل مشرف المجموعة')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'المستخدمون والمشرفون' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'خريطة مواقع الأعضاء' }));
    expect(screen.getByText(/لا يُتتبع أحد/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('radio', { name: SECTIONS.User }));
    expect(screen.queryByRole('button', { name: 'إدارة أعضاء الفريق' })).toBeNull();
    expect(screen.getByRole('button', { name: 'التشييك المباشر' })).toBeOnTheScreen();
  });

  it('says when nothing matches, and starts the search over', async () => {
    await signedInAs('User');
    await show();
    await fireEvent.changeText(screen.getByRole('search'), 'zzz');
    expect(await screen.findByText('لا توجد إرشادات مطابقة لبحثك')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إعادة ضبط البحث' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'التشييك المباشر' })).toBeOnTheScreen());
    expect(screen.getByRole('search').props.value).toBe('');
  });

  it('expands and collapses every topic', async () => {
    await signedInAs('User');
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'توسيع الكل' }));
    expect(screen.getByText(/اختر «غير مقيّد»/)).toBeOnTheScreen();
    expect(screen.getByText(/المكالمة توقف التسجيل/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'طي الكل' }));
    expect(screen.queryByText(/اختر «غير مقيّد»/)).toBeNull();
  });
});
