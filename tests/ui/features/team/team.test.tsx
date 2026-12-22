import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { AdminOverviewScreen } from '@/features/team/AdminOverviewScreen';
import { MatchedPlatesScreen } from '@/features/team/MatchedPlatesScreen';
import { LocationGuardProvider } from '@/features/location/LocationGuard';
import { MemberLocationsScreen } from '@/features/team/MemberLocationsScreen';
import { TeamScreen } from '@/features/team/TeamScreen';

import { fail, ok, requestOf, routeFetch } from '../../../utils/api';
import { dataFile, dataFilesReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})) }));

const member = (overrides: Record<string, unknown> = {}) => ({
  id: 'u1',
  fullName: 'سارة أحمد',
  username: null,
  email: 'sara@example.com',
  isActive: true,
  createdAt: '2026-11-01T10:00:00Z',
  permissions: { canManageCheckFiles: false, canUploadDataFiles: true, canSort: true },
  ...overrides,
});

const members = (items: unknown[], totalCount = items.length) => ok({ items, pageNumber: 1, pageSize: 20, totalCount });

const plate = (overrides: Record<string, unknown> = {}) => ({
  source: 'LiveCheck',
  id: 1,
  userId: 'u1',
  userFullName: 'سارة أحمد',
  recorderName: null,
  normalizedPlate: 'ابج1234',
  rawPlate: 'ا ب ج ١٢٣٤',
  vehicleType: 'كامري',
  district: 'الملز',
  street: 'الستين',
  notes: null,
  locationLink: 'https://maps.google.com/?q=24.7,46.7',
  recordedAt: '2026-12-05T10:00:00Z',
  sessionId: null,
  appendedToDataFileId: null,
  ...overrides,
});

const all = (fetchMock: jest.Mock) => fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i));

beforeEach(async () => {
  await signedInAs('Admin');
});

describe('TeamScreen', () => {
  it('lists members with their permissions, searches and pages', async () => {
    const fetchMock = routeFetch({
      'GET /admin/users': () => members([member(), member({ id: 'u2', fullName: 'خالد', isActive: false, permissions: { canManageCheckFiles: false, canUploadDataFiles: false, canSort: false } })], 25),
    });
    await renderSignedIn(<TeamScreen />);
    const card = await screen.findByRole('button', { name: 'العضو سارة أحمد' });
    expect(within(card).getByText('sara@example.com')).toBeOnTheScreen();
    expect(within(card).getByText('نشط')).toBeOnTheScreen();
    expect(within(card).getByText('رفع ملفات البيانات')).toBeOnTheScreen();
    expect(within(card).getByText('الفرز')).toBeOnTheScreen();
    expect(within(screen.getByRole('button', { name: 'العضو خالد' })).getByText('موقوف')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText('بحث بالاسم'), 'سارة');
    await waitFor(() => expect(all(fetchMock).some((r) => r.query.get('searchTerm') === 'سارة')).toBe(true));
    await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
    await waitFor(() => expect(all(fetchMock).some((r) => r.query.get('pageNumber') === '2')).toBe(true));
  });

  it('edits a member, sets permissions, and resets the device after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /admin/users': () => members([member()]),
      'GET /admin/users/u1': () => ok(member()),
      'PUT /admin/users/u1': () => ok(member({ fullName: 'سارة علي' })),
      'PUT /admin/users/u1/permissions': ({ body }) => ok(body),
      'POST /admin/users/u1/reset-device': () => ok(true),
    });
    await renderSignedIn(<TeamScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'العضو سارة أحمد' }));

    await fireEvent.changeText(await screen.findByLabelText('البريد الإلكتروني'), 'bad');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ البيانات' }));
    expect(await screen.findByText('البريد الإلكتروني غير صالح.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('الاسم'), 'سارة علي');
    await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), 'sara@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ البيانات' }));
    expect(await screen.findByText('تم حفظ بيانات العضو.')).toBeOnTheScreen();
    expect(all(fetchMock).find((r) => r.method === 'PUT' && r.path === '/admin/users/u1')!.body).toEqual({ fullName: 'سارة علي', email: 'sara@example.com' });

    await fireEvent(screen.getByRole('switch', { name: 'إدارة ملفات التشييك' }), 'valueChange', true);
    expect(await screen.findByText('تم تحديث الصلاحيات.')).toBeOnTheScreen();
    expect(all(fetchMock).find((r) => r.path === '/admin/users/u1/permissions')!.body).toEqual({
      canManageCheckFiles: true,
      canUploadDataFiles: true,
      canSort: true,
    });

    await fireEvent.press(screen.getByRole('button', { name: 'إعادة تعيين الجهاز' }));
    expect(await screen.findByText(/يربط العضو هاتفه الجديد عند تسجيل الدخول القادم/)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'إعادة التعيين' }).at(-1)!);
    expect(await screen.findByText('تمت إعادة تعيين الجهاز.')).toBeOnTheScreen();
  });

  it('removes a member from the group after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /admin/users': () => members([member()]),
      'GET /admin/users/u1': () => ok(member()),
      'DELETE /admin/users/u1/group': () => ok(true),
    });
    await renderSignedIn(<TeamScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'العضو سارة أحمد' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إزالة من المجموعة' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'إزالة' }).at(-1)!);
    expect(await screen.findByText('أُزيل العضو من المجموعة.')).toBeOnTheScreen();
    expect(all(fetchMock).some((r) => r.method === 'DELETE')).toBe(true);
  });

  it('chooses the data files a member may sort against', async () => {
    const fetchMock = routeFetch({
      'GET /admin/users': () => members([member({ permissions: { canManageCheckFiles: false, canUploadDataFiles: false, canSort: false } })]),
      'GET /admin/users/u1': () => ok(member({ permissions: { canManageCheckFiles: false, canUploadDataFiles: false, canSort: false } })),
      'GET /data-files': () => ok(dataFilesReply([dataFile({ id: 'f1', fileName: 'الملز.xlsx' }), dataFile({ id: 'f2', fileName: 'العليا.xlsx' })])),
      'GET /admin/users/u1/data-file-permissions': () =>
        ok([{ dataFileId: 'f1', fileName: 'الملز.xlsx', grantedByAdminId: 'a', grantedByAdminName: 'المشرف', createdAt: '2026-12-01T00:00:00Z' }]),
      'PUT /admin/users/u1/data-file-permissions': () => ok([]),
    });
    await renderSignedIn(<TeamScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'العضو سارة أحمد' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'ملفات الفرز' }));
    expect(await screen.findByText(/صلاحية الفرز مغلقة لهذا العضو/)).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'الملز.xlsx' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'العليا.xlsx' })).not.toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'تحديد الكل' }));
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ الملفات' }));
    expect(await screen.findByText('تم حفظ ملفات الفرز.')).toBeOnTheScreen();
    expect(all(fetchMock).find((r) => r.method === 'PUT' && r.path?.endsWith('data-file-permissions'))!.body).toEqual({ dataFileIds: ['f1', 'f2'] });
  });

  it("opens a member's matched plates", async () => {
    routeFetch({ 'GET /admin/users': () => members([member()]), 'GET /admin/users/u1': () => ok(member()) });
    await renderSignedIn(<TeamScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'العضو سارة أحمد' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'اللوحات المطابقة' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/matched-plates', params: { userId: 'u1', name: 'سارة أحمد' } });
  });
});

describe('MatchedPlatesScreen', () => {
  it('shows the group plates by source, searches, and opens the details', async () => {
    const fetchMock = routeFetch({
      'GET /admin/matched-plates': () =>
        ok({ items: [plate(), plate({ source: 'Archive', id: 1, rawPlate: 'س ص ٩٩', normalizedPlate: 'سص99', recorderName: 'خالد', notes: 'أمام البنك' })], pageNumber: 1, pageSize: 20, totalCount: 2 }),
    });
    await renderSignedIn(<MatchedPlatesScreen />);
    expect(await screen.findByRole('tab', { name: 'الكل (2)' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'أرشيف التسجيل (1)' }));
    expect(screen.queryByText('ا ب ج ١٢٣٤')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'تفاصيل س ص ٩٩' }));
    expect(await screen.findByText('أمام البنك')).toBeOnTheScreen();
    expect(screen.getByText('خالد')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expect.stringContaining('س ص ٩٩'));

    await fireEvent.changeText(screen.getByPlaceholderText('بحث باللوحة أو العضو'), 'خالد');
    await waitFor(() => expect(all(fetchMock).some((r) => r.query.get('searchTerm') === 'خالد')).toBe(true));
  });

  it("reads one member's plates and opens the map link", async () => {
    const fetchMock = routeFetch({ 'GET /admin/users/u1/matched-plates': () => ok({ items: [plate()], pageNumber: 1, pageSize: 20, totalCount: 1 }) });
    await renderSignedIn(<MatchedPlatesScreen userId="u1" name="سارة أحمد" />);
    expect(await screen.findByText('لوحات سارة أحمد المطابقة')).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'تفاصيل ا ب ج ١٢٣٤' }));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(await screen.findByRole('button', { name: 'فتح الموقع' }));
    expect(open).toHaveBeenCalledWith('https://maps.google.com/?q=24.7,46.7');
    expect(requestOf(fetchMock).path).toBe('/admin/users/u1/matched-plates');
  });
});

const renderLocations = () =>
  renderSignedIn(
    <LocationGuardProvider>
      <MemberLocationsScreen />
    </LocationGuardProvider>,
  );

describe('MemberLocationsScreen', () => {
  it('requests the locations, maps the available ones and lists the rest', async () => {
    routeFetch({
      'POST /member-locations/request': () =>
        ok([
          { fullName: 'سارة أحمد', latitude: 24.7, longitude: 46.6, isAvailable: true },
          { fullName: 'خالد', latitude: null, longitude: null, isAvailable: false },
        ]),
    });
    await renderLocations();
    await fireEvent.press(screen.getByRole('button', { name: 'طلب المواقع' }));
    expect(await screen.findByText('1 غير متاح')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'عرض قائمة الأعضاء' }));
    expect(screen.getByText('الجهاز مقفل أو خدمة الموقع غير مفعلة')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'تركيز على سارة أحمد' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'موقع سارة أحمد' }));

    await fireEvent.press(screen.getByRole('button', { name: 'نسخ إحداثيات سارة أحمد' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('24.700000, 46.600000');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'خرائط Google' }));
    expect(open).toHaveBeenCalledWith('https://www.google.com/maps/search/?api=1&query=24.7,46.6');
  });

  it('shows the seconds left when asked again too soon', async () => {
    routeFetch({ 'POST /member-locations/request': () => fail(429, 'استنى 4 ثواني قبل ما تطلب تاني.') });
    await renderLocations();
    await fireEvent.press(screen.getByRole('button', { name: 'طلب المواقع' }));
    expect(await screen.findByRole('button', { name: 'انتظر 4 ث' })).toBeDisabled();
  });

  it('says when the group has no members', async () => {
    routeFetch({ 'POST /member-locations/request': () => ok([]) });
    await renderLocations();
    await fireEvent.press(screen.getByRole('button', { name: 'طلب المواقع' }));
    expect(await screen.findByText('لا يوجد أعضاء في مجموعتك')).toBeOnTheScreen();
  });
});

describe('AdminOverviewScreen', () => {
  it('shows the admin, the group and the member count', async () => {
    routeFetch({
      'GET /Auth/me/group': () => ok({ isInGroup: true, userRole: 'Admin', groupId: 'g1', groupName: 'الرياض' }),
      'GET /admin/users': () => members([member()], 12),
    });
    await renderSignedIn(<AdminOverviewScreen />);
    expect(await screen.findByText('الرياض')).toBeOnTheScreen();
    expect(await screen.findByText('12')).toBeOnTheScreen();
    expect(screen.getByText('مشرف')).toBeOnTheScreen();
  });
});
