import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { MESSAGES } from '@/api/errors';
import { AccountPopups } from '@/features/account/AccountPopups';
import { AdminsScreen } from '@/features/superadmin/AdminsScreen';
import { GroupScreen } from '@/features/superadmin/GroupScreen';
import { GroupsScreen } from '@/features/superadmin/GroupsScreen';
import { SystemScreen } from '@/features/superadmin/SystemScreen';
import { UsersScreen } from '@/features/superadmin/UsersScreen';

import { fail, ok, requestOf, routeFetch } from '../../../utils/api';
import { checkFile, dataFile, dataFilesReply, signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() }, Stack: { Screen: () => null } }));

const page = (items: unknown[]) => ok({ items, pageNumber: 1, pageSize: 100, totalCount: items.length });

const admin = (overrides: Record<string, unknown> = {}) => ({
  id: 'a1',
  fullName: 'منى المشرفة',
  email: 'mona@x.com',
  isActive: true,
  canRecord: true,
  canCheck: false,
  createdAt: '2026-11-01T00:00:00Z',
  administeredGroupId: 'g1',
  administeredGroupName: 'الرياض',
  subscriptionExpiresAt: null,
  ...overrides,
});
const freeAdmin = (overrides: Record<string, unknown> = {}) => admin({ id: 'a5', fullName: 'علي', email: 'ali@x.com', administeredGroupId: null, administeredGroupName: null, ...overrides });

const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'u5',
  fullName: 'سارة',
  email: 'sara@x.com',
  isActive: true,
  canRecord: true,
  canCheck: true,
  createdAt: '2026-11-01T00:00:00Z',
  groupId: 'g1',
  groupName: 'الرياض',
  subscriptionExpiresAt: null,
  maxDataFileRows: null,
  permissions: { canManageCheckFiles: false, canUploadDataFiles: false, canSort: true },
  ...overrides,
});

const group = (overrides: Record<string, unknown> = {}) => ({
  id: 'g1',
  name: 'الرياض',
  isActive: true,
  adminId: 'a1',
  adminName: 'منى المشرفة',
  membersCount: 1,
  createdAt: '2026-11-01T00:00:00Z',
  maxDataFileRows: null,
  ...overrides,
});

const calls = (fetchMock: jest.Mock) => fetchMock.mock.calls.map((_c, i) => requestOf(fetchMock, i));
const press = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('button', { name }));
const ALL = { canManageCheckFiles: true, canUploadDataFiles: true, canSort: true };

beforeEach(async () => {
  await signedInAs('SuperAdmin');
});

describe('AdminsScreen', () => {
  it('lists admins and creates one with a checked form', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin(), freeAdmin({ isActive: false })]),
      'POST /super-admin/admins': ({ body }) => ok(admin({ id: 'a3', ...(body as object) })),
    });
    await renderSignedIn(<AdminsScreen />);
    const card = await screen.findByRole('button', { name: 'المشرف منى المشرفة' });
    expect(within(card).getByText('يدير: الرياض')).toBeOnTheScreen();
    expect(within(card).getByLabelText('التسجيل: مفعّل')).toBeOnTheScreen();
    expect(within(card).getByLabelText('التشييك: غير مفعّل')).toBeOnTheScreen();
    expect(within(card).getByText('غير محدود')).toBeOnTheScreen();
    expect(within(screen.getByRole('button', { name: 'المشرف علي' })).getByText('لم تُعيّن مجموعة بعد')).toBeOnTheScreen();

    await press('مشرف جديد');
    await fireEvent.changeText(screen.getByLabelText('الاسم الكامل'), 'ريم');
    await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), 'reem@x.com');
    await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), '123');
    await press('إنشاء الحساب');
    expect(await screen.findByText('كلمة المرور 8 أحرف على الأقل.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), '12345678');
    await press('إنشاء الحساب');
    expect(await screen.findByText('تم إنشاء الحساب.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'POST')!.body).toEqual({ fullName: 'ريم', email: 'reem@x.com', password: '12345678' });
  });

  it('disables after confirming, sets features, and resets the device', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin()]),
      'PATCH /super-admin/admins/a1/toggle-active': () => ok(true),
      'PATCH /super-admin/admins/a1/features': ({ body }) => ok(body),
      'POST /super-admin/admins/a1/reset-device': () => ok(true),
    });
    await renderSignedIn(<AdminsScreen />);
    await press('تعطيل منى المشرفة');
    await press('نعم، تعطيل');
    expect(await screen.findByText('تم تعطيل الحساب.')).toBeOnTheScreen();

    await press('المشرف منى المشرفة');
    await fireEvent(await screen.findByRole('switch', { name: 'التشييك' }), 'valueChange', true);
    await waitFor(() => expect(calls(fetchMock).find((r) => r.path?.endsWith('/features'))?.body).toEqual({ canRecord: true, canCheck: true }));

    await press('فك ارتباط الجهاز');
    await press('فك الارتباط');
    expect(await screen.findByText('تم فك ارتباط الجهاز.')).toBeOnTheScreen();
  });

  it('puts a feature back and says why when the server refuses it', async () => {
    routeFetch({
      'GET /super-admin/admins': () => page([admin()]),
      'PATCH /super-admin/admins/a1/features': () => fail(404, 'المستخدم غير موجود.'),
    });
    await renderSignedIn(<AdminsScreen />);
    await press('المشرف منى المشرفة');
    await fireEvent(await screen.findByRole('switch', { name: 'التشييك' }), 'valueChange', true);
    expect(await screen.findByText('المستخدم غير موجود.')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'التشييك' })).not.toBeChecked();
  });

  it('extends the subscription by quick months with a preview', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin({ subscriptionExpiresAt: '2099-01-10T10:00:00Z' })]),
      'PUT /super-admin/admins/a1/subscription': () => ok('2099-04-10T10:00:00Z', 'تم تحديث الاشتراك.'),
    });
    await renderSignedIn(<AdminsScreen />);
    await press('اشتراك منى المشرفة');
    await fireEvent.press(screen.getByRole('radio', { name: '+ 3 أشهر' }));
    expect(screen.getByText(/2099\/04\/10/)).toBeOnTheScreen();
    await press('تأكيد وحفظ فترة الاشتراك');
    expect(await screen.findByText('تم تحديث الاشتراك.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ months: 3 });
  });

  it('sets an exact day from the calendar, and refuses a time that has passed', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 22, 15, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'nextTick', 'performance'] });
    try {
      const fetchMock = routeFetch({
        'GET /super-admin/admins': () => page([admin()]),
        'PUT /super-admin/admins/a1/subscription': () => ok(null),
      });
      await renderSignedIn(<AdminsScreen />);
      await press('اشتراك منى المشرفة');
      await fireEvent.press(screen.getByRole('radio', { name: 'تاريخ محدد' }));
      expect(screen.getByRole('button', { name: '21 ديسمبر 2026' })).toBeDisabled();
      await press('22 ديسمبر 2026');
      await fireEvent.press(screen.getByRole('radio', { name: 'صباحاً' }));
      await press('تأكيد وحفظ فترة الاشتراك');
      expect(await screen.findByText('تاريخ الانتهاء لازم يكون في المستقبل.')).toBeOnTheScreen();
      expect(calls(fetchMock).some((r) => r.method === 'PUT')).toBe(false);

      await press('الشهر التالي');
      await press('31 يناير 2027');
      await press('الدقيقة أكثر');
      await press('تأكيد وحفظ فترة الاشتراك');
      await waitFor(() => expect(calls(fetchMock).find((r) => r.method === 'PUT')?.body).toEqual({ expiresAt: new Date(2027, 0, 31, 11, 0).toISOString() }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('turns an admin without a group into a user, and deletes one', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin(), freeAdmin()]),
      'POST /super-admin/admins/a5/demote-to-user': () => ok(user({ id: 'a5' })),
      'DELETE /super-admin/users/a5': () => ok({ transferredDataFiles: 0, transferredCheckFiles: 0, transferredToAdminName: null }),
    });
    await renderSignedIn(<AdminsScreen />);
    await press('تحويل علي إلى مستخدم');
    await fireEvent(await screen.findByRole('switch', { name: 'رفع ملفات البيانات' }), 'valueChange', false);
    await press('تأكيد التحويل');
    expect(await screen.findByText('أصبح علي مستخدماً عادياً.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'POST')!.body).toEqual({ ...ALL, canUploadDataFiles: false });

    // Whoever leads a group can be neither.
    expect(screen.queryByRole('button', { name: 'حذف منى المشرفة' })).toBeNull();
    await press('حذف علي');
    await press('حذف نهائي');
    expect(await screen.findByText('حُذف الحساب.')).toBeOnTheScreen();
  });

  it("opens the files of the admin's group", async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin()]),
      'GET /super-admin/groups/g1/files': () => ok({ dataFiles: dataFilesReply([dataFile()], { maxRows: 10000, remainingRows: 7500 }), checkFiles: [checkFile()] }),
    });
    await renderSignedIn(<AdminsScreen />);
    await press('ملفات واستهلاك منى المشرفة');
    expect(await screen.findByText('حي الملز.xlsx')).toBeOnTheScreen();
    expect(screen.getByLabelText('المتبقي: 7,500')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'ملفات التشييك (1)' }));
    expect(screen.getByText('المجمع ديسمبر.xlsx')).toBeOnTheScreen();
    expect(calls(fetchMock).some((r) => r.path === '/super-admin/users/a1/files')).toBe(false);
  });
});

describe('UsersScreen', () => {
  const users = [
    user(),
    user({ id: 'u2', fullName: 'خالد', isActive: false, groupId: null, groupName: null }),
    user({ id: 'u3', fullName: 'منى', subscriptionExpiresAt: '2020-01-01T00:00:00Z', groupId: 'g2', groupName: 'جدة' }),
  ];

  it('counts and filters users', async () => {
    routeFetch({ 'GET /super-admin/users': () => page(users) });
    await renderSignedIn(<UsersScreen />);
    expect(await screen.findByRole('tab', { name: 'الإجمالي: 3' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'بدون مجموعة: 1' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'اشتراك منتهٍ: 1' }));
    expect(screen.getByRole('button', { name: 'المستخدم منى' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'المستخدم سارة' })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'الإجمالي: 3' }));
    await fireEvent.changeText(screen.getByPlaceholderText('بحث بالاسم أو البريد أو المجموعة'), 'جدة');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'المستخدم سارة' })).toBeNull());
    expect(screen.getByRole('button', { name: 'المستخدم منى' })).toBeOnTheScreen();
  });

  it('filters by a group, and shows everyone again when nobody is left', async () => {
    routeFetch({ 'GET /super-admin/users': () => page(users) });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('radio', { name: 'جدة (1)' }));
    expect(screen.getByRole('button', { name: 'المستخدم منى' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'المستخدم سارة' })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'المعطلون: 1' }));
    await press('عرض كل الباحثين');
    expect(screen.getByRole('button', { name: 'المستخدم سارة' })).toBeOnTheScreen();
  });

  it('creates a user in a group with permissions', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'GET /super-admin/groups': () => page([group(), group({ id: 'g2', name: 'جدة' }), group({ id: 'g3', name: 'تبوك', isActive: false })]),
      'POST /super-admin/users': ({ body }) => ok(user({ id: 'u9', ...(body as object) })),
    });
    await renderSignedIn(<UsersScreen />);
    await press('مستخدم جديد');
    await fireEvent.changeText(screen.getByLabelText('الاسم الكامل'), 'ريم');
    await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), 'reem@x.com');
    await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), '12345678');
    await press('اختيار مجموعة');
    await fireEvent.press(await screen.findByRole('radio', { name: 'جدة' }));
    await fireEvent(screen.getByRole('switch', { name: 'رفع ملفات البيانات' }), 'valueChange', true);
    await press('إنشاء الحساب');
    expect(await screen.findByText('تم إنشاء الحساب.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'POST')!.body).toEqual({
      fullName: 'ريم',
      email: 'reem@x.com',
      password: '12345678',
      groupId: 'g2',
      permissions: { canManageCheckFiles: false, canUploadDataFiles: true, canSort: false },
    });
  });

  it('moves a user to another group and removes them from it', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'GET /super-admin/groups': () => page([group(), group({ id: 'g2', name: 'جدة' }), group({ id: 'g3', name: 'تبوك', isActive: false })]),
      'PATCH /super-admin/users/u5/assign-group': () => ok(true),
      'DELETE /super-admin/users/u5/group': () => ok(true),
    });
    await renderSignedIn(<UsersScreen />);
    await press('المستخدم سارة');
    await press('نقل إلى مجموعة');
    // The one they are in, and a disabled one, which the server refuses.
    expect(await screen.findByRole('radio', { name: 'الرياض' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'تبوك' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'تأكيد النقل' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'جدة' }));
    await press('تأكيد النقل');
    expect(await screen.findByText('أصبح سارة في مجموعة «جدة».')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.path === '/super-admin/users/u5/assign-group')!.body).toEqual({ groupId: 'g2' });

    await press('المستخدم سارة');
    await press('إزالة من المجموعة');
    await press('تأكيد الإزالة');
    expect(await screen.findByText('أُزيل المستخدم من المجموعة.')).toBeOnTheScreen();
  });

  it('sets the row limit only for a user without a group', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'PUT /super-admin/users/u2/data-row-limit': ({ body }) => ok((body as { maxRows: number | null }).maxRows),
    });
    await renderSignedIn(<UsersScreen />);
    await press('المستخدم سارة');
    expect(await screen.findByText('حسب المجموعة')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'حد صفوف البيانات' })).toBeNull();
    await press('إغلاق');

    await press('المستخدم خالد');
    await press('حد صفوف البيانات');
    await fireEvent(screen.getByRole('switch', { name: 'بلا حد' }), 'valueChange', false);
    await fireEvent.changeText(screen.getByLabelText('الحد الأقصى للصفوف'), '5000');
    await press('حفظ الحد');
    expect(await screen.findByText('تم تحديث الحد.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ maxRows: 5000 });
  });

  it('makes a user without a group an admin after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'POST /super-admin/users/u2/promote-to-admin': () => ok(freeAdmin({ id: 'u2', fullName: 'خالد', isActive: false })),
    });
    await renderSignedIn(<UsersScreen />);
    await screen.findByRole('button', { name: 'المستخدم سارة' });
    // The server refuses whoever is in a group.
    expect(screen.queryByRole('button', { name: 'ترقية سارة إلى مشرف' })).toBeNull();
    await press('المستخدم سارة');
    expect(await screen.findByRole('button', { name: 'ترقية إلى مشرف' })).toBeDisabled();
    await press('إغلاق');

    await press('ترقية خالد إلى مشرف');
    expect(await screen.findByText(/الحساب معطل الآن/)).toBeOnTheScreen();
    expect(calls(fetchMock).some((r) => r.method === 'POST')).toBe(false);
    await press('تأكيد الترقية');
    expect(await screen.findByText('أصبح خالد مشرفاً. تجده في تبويب «المشرفين».')).toBeOnTheScreen();
  });

  it('deletes a user after confirming and reports the transfer', async () => {
    routeFetch({
      'GET /super-admin/users': () => page(users),
      'DELETE /super-admin/users/u5': () => ok({ transferredDataFiles: 2, transferredCheckFiles: 1, transferredToAdminName: 'منى المشرفة' }),
    });
    await renderSignedIn(<UsersScreen />);
    await press('المستخدم سارة');
    await press('حذف المستخدم');
    await press('حذف نهائي');
    expect(await screen.findByText('حُذف المستخدم. نُقل 2 ملف بيانات و1 ملف تشييك إلى منى المشرفة.')).toBeOnTheScreen();
  });

  it('edits a user with an optional new password', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'PUT /super-admin/users/u5': ({ body }) => ok(user(body as Record<string, unknown>)),
    });
    await renderSignedIn(<UsersScreen />);
    await press('المستخدم سارة');
    await press('تعديل البيانات');
    await fireEvent.changeText(screen.getByLabelText('الاسم الكامل'), 'سارة علي');
    await press('حفظ التعديلات');
    expect(await screen.findByText('تم حفظ البيانات.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ fullName: 'سارة علي', email: 'sara@x.com' });
  });
});

describe('GroupsScreen', () => {
  it('counts and filters groups, and creates one led by an admin who is free', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group(), group({ id: 'g2', name: 'جدة', adminId: null, adminName: null, isActive: false, membersCount: 0 })]),
      'GET /super-admin/admins': () => page([admin(), freeAdmin()]),
      'POST /super-admin/groups': ({ body }) => ok(group({ id: 'g3', ...(body as object) })),
    });
    await renderSignedIn(<GroupsScreen />);
    await fireEvent.press(await screen.findByRole('tab', { name: 'بدون مشرف: 1' }));
    expect(screen.queryByRole('button', { name: 'المجموعة الرياض' })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'الإجمالي: 2' }));

    await press('مجموعة جديدة');
    await fireEvent.changeText(screen.getByLabelText('اسم المجموعة'), 'الدمام');
    await press('إنشاء المجموعة');
    expect(await screen.findByText('اختر مشرف المجموعة.')).toBeOnTheScreen();
    expect(await screen.findByRole('radio', { name: 'منى المشرفة' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'علي' }));
    await press('إنشاء المجموعة');
    expect(await screen.findByText('تم إنشاء المجموعة.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'POST')!.body).toEqual({ name: 'الدمام', adminId: 'a5' });

    await press('المجموعة الرياض');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/group-details', params: { id: 'g1' } });
  });

  it('shows a long list a page at a time, and a search from its first page', async () => {
    const many = Array.from({ length: 45 }, (_, i) => group({ id: `g${i + 1}`, name: `فريق ${i + 1}` }));
    routeFetch({ 'GET /super-admin/groups': () => page(many) });
    await renderSignedIn(<GroupsScreen />);
    expect(await screen.findByRole('button', { name: 'المجموعة فريق 20' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'المجموعة فريق 21' })).toBeNull();
    await press('الصفحة 3');
    expect(screen.getByRole('button', { name: 'المجموعة فريق 45' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText('بحث باسم المجموعة أو المشرف'), 'فريق');
    expect(await screen.findByRole('button', { name: 'المجموعة فريق 1' })).toBeOnTheScreen();
  });

  it('keeps a group that still has members, and shows why the server refused to delete an empty one', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group(), group({ id: 'g2', name: 'جدة', membersCount: 0 })]),
      'DELETE /super-admin/groups/g2': () => fail(409, 'الجروب اتضاف له أعضاء، حاول تاني.'),
    });
    await renderSignedIn(<GroupsScreen />);
    await press('حذف الرياض');
    expect(await screen.findByText('لا تُحذف المجموعة إلا وهي فارغة. أزل أعضاءها أولاً.')).toBeOnTheScreen();
    expect(calls(fetchMock).some((r) => r.method === 'DELETE')).toBe(false);

    await press('حذف جدة');
    await press('حذف المجموعة');
    expect(await screen.findByText('الجروب اتضاف له أعضاء، حاول تاني.')).toBeOnTheScreen();
  });

  it('hands a group to one of its active members, with what the admin before may do', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group({ membersCount: 2 })]),
      'GET /super-admin/users': () => page([user(), user({ id: 'u6', fullName: 'خالد', isActive: false })]),
      'PUT /super-admin/groups/g1/transfer-admin': () =>
        ok({ groupId: 'g1', oldAdminId: 'a1', oldAdminName: 'منى المشرفة', newAdminId: 'u5', newAdminName: 'سارة', transferredDataFilesCount: 3, transferredCheckFilesCount: 1 }),
    });
    await renderSignedIn(<GroupsScreen />);
    await press('نقل إشراف الرياض');
    expect(await screen.findByRole('radio', { name: 'خالد' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'تأكيد نقل الإشراف' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'سارة' }));
    await press('تأكيد نقل الإشراف');
    expect(await screen.findByText('أصبح سارة مشرف المجموعة. انتقل إليه 3 ملف بيانات و1 ملف تشييك.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ newAdminUserId: 'u5', oldAdminPermissions: ALL });
  });
});

describe('GroupScreen', () => {
  it('adds a registered researcher and removes a member', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group()]),
      'GET /super-admin/users': ({ query }) => page(query.get('groupId') ? [user()] : [user(), user({ id: 'u7', fullName: 'ريم', groupId: 'g2', groupName: 'جدة' })]),
      'PATCH /super-admin/users/u7/assign-group': () => ok(true),
      'DELETE /super-admin/users/u5/group': () => ok(true),
    });
    await renderSignedIn(<GroupScreen id="g1" />);
    expect(await screen.findByRole('button', { name: 'المستخدم سارة' })).toBeOnTheScreen();

    await press('إضافة باحث');
    expect(await screen.findByText('الآن في «جدة»، ويُنقل منها')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'ريم' }));
    await press('إضافة إلى المجموعة');
    expect(await screen.findByText('أُضيف «ريم» إلى المجموعة.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PATCH')!.body).toEqual({ groupId: 'g1' });

    await press('إزالة سارة');
    await press('تأكيد الإزالة');
    expect(await screen.findByText('أُزيل المستخدم من المجموعة.')).toBeOnTheScreen();
  });

  it('gives the group another admin, and disables it after confirming', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group()]),
      'GET /super-admin/users': () => page([user()]),
      'GET /super-admin/admins': () => page([admin(), freeAdmin()]),
      'PATCH /super-admin/groups/g1/assign-admin': () => ok(group({ adminId: 'a5' })),
      'PATCH /super-admin/groups/g1/toggle-active': () => ok(true),
    });
    await renderSignedIn(<GroupScreen id="g1" />);
    await press('تعيين مشرف آخر');
    await fireEvent.press(await screen.findByRole('radio', { name: 'علي' }));
    await press('تعيين المشرف');
    expect(await screen.findByText('أصبح علي مشرف المجموعة.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.path?.endsWith('/assign-admin'))!.body).toEqual({ adminId: 'a5' });

    await press('تعطيل المجموعة');
    expect(await screen.findByText(/لن يستطيع أعضاؤها الدخول/)).toBeOnTheScreen();
    await press('نعم، تعطيل');
    expect(await screen.findByText('تم تعطيل المجموعة.')).toBeOnTheScreen();
  });

  it('says so when the group is gone', async () => {
    routeFetch({ 'GET /super-admin/groups': () => page([]), 'GET /super-admin/users': () => page([]) });
    await renderSignedIn(<GroupScreen id="g1" />);
    expect(await screen.findByText('هذه المجموعة لم تعد موجودة')).toBeOnTheScreen();
    await act(async () => undefined);
  });
});

describe('SystemScreen', () => {
  it('shows the system counts', async () => {
    routeFetch({
      'GET /super-admin/groups': () => page([group(), group({ id: 'g2', isActive: false })]),
      'GET /super-admin/admins': () => page([admin()]),
      'GET /super-admin/users': () => page([user(), user({ id: 'u2', isActive: false })]),
    });
    await renderSignedIn(<SystemScreen />);
    expect(await screen.findByLabelText('مجموعات العمل: 2، 1 نشطة')).toBeOnTheScreen();
    expect(screen.getByLabelText('مشرفو المجموعات: 1، 1 نشط')).toBeOnTheScreen();
    expect(screen.getByLabelText('الباحثون الميدانيون: 2، 1 نشط')).toBeOnTheScreen();
    expect(screen.getByLabelText('حسابات معطلة: 1')).toBeOnTheScreen();
    expect(screen.getByText('متصل')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'تسجيل الخروج من الحساب' })).toBeOnTheScreen();
  });

  it('says so when the server answers with an error', async () => {
    routeFetch({
      'GET /super-admin/groups': () => fail(500, 'خطأ في الخادم.'),
      'GET /super-admin/admins': () => page([admin()]),
      'GET /super-admin/users': () => page([user()]),
    });
    await renderSignedIn(<SystemScreen />);
    expect(await screen.findByText(MESSAGES.server)).toBeOnTheScreen();
    expect(screen.getByText('متعثر')).toBeOnTheScreen();
  });
});

describe('broadcast', () => {
  const open = async (send: Parameters<typeof routeFetch>[0][string]) => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group()]),
      'GET /super-admin/admins': () => page([admin()]),
      'GET /super-admin/users': () => page([user()]),
      'POST /Notifications/broadcast': send,
    });
    await renderSignedIn(
      <>
        <SystemScreen />
        <AccountPopups />
      </>,
    );
    await press('إرسال إشعار عام للجميع');
    return fetchMock;
  };

  it('sends only after a second look at the message', async () => {
    const fetchMock = await open(() => ok(null, 'تمت جدولة إرسال الإشعار لجميع المستخدمين.'));
    await press('إرسال الإشعار للجميع');
    expect(await screen.findByText('اكتب نص الإشعار.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('نص الإشعار'), ' صيانة الليلة ');
    await press('إرسال الإشعار للجميع');
    expect(await screen.findByText('صيانة الليلة')).toBeOnTheScreen();
    expect(calls(fetchMock).some((r) => r.method === 'POST')).toBe(false);

    // Going back keeps what was written.
    await press('مراجعة');
    expect(screen.getByLabelText('نص الإشعار')).toHaveDisplayValue(' صيانة الليلة ');
    await press('إرسال الإشعار للجميع');
    await press('إرسال الآن');
    expect(await screen.findByText('الإشعار في طريقه إلى المستخدمين.')).toBeOnTheScreen();
    expect(calls(fetchMock).filter((r) => r.method === 'POST').map((r) => r.body)).toEqual([{ message: 'صيانة الليلة' }]);
  });

  it('keeps the message when the server could not take it', async () => {
    await open(() => fail(503, 'تعذر جدولة الإشعار.'));
    await fireEvent.changeText(await screen.findByLabelText('نص الإشعار'), 'صيانة');
    await press('إرسال الإشعار للجميع');
    await press('إرسال الآن');
    expect(await screen.findByText(MESSAGES.server)).toBeOnTheScreen();
    expect(screen.getByText('صيانة')).toBeOnTheScreen();
  });
});
