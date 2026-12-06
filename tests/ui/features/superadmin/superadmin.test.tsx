import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { AdminsScreen } from '@/features/superadmin/AdminsScreen';
import { GroupsScreen } from '@/features/superadmin/GroupsScreen';
import { SystemScreen } from '@/features/superadmin/SystemScreen';
import { UsersScreen } from '@/features/superadmin/UsersScreen';

import { fail, ok, requestOf, routeFetch } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';
import { renderSignedIn } from '../../../utils/render';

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

const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'u1',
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
const lastConfirm = (name: string) => screen.getAllByRole('button', { name }).at(-1)!;

beforeEach(async () => {
  await signedInAs('SuperAdmin');
});

describe('AdminsScreen', () => {
  it('lists admins and creates one with a checked form', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin(), admin({ id: 'a2', fullName: 'خالد', administeredGroupId: null, administeredGroupName: null, isActive: false })]),
      'POST /super-admin/admins': ({ body }) => ok(admin({ id: 'a3', ...(body as object) })),
    });
    await renderSignedIn(<AdminsScreen />);
    const card = await screen.findByRole('button', { name: 'المشرف منى المشرفة' });
    expect(within(card).getByText('الرياض')).toBeOnTheScreen();
    expect(within(card).getByText('التسجيل')).toBeOnTheScreen();
    expect(within(card).queryByText('التشييك')).toBeNull();
    expect(within(card).getByText('غير محدود')).toBeOnTheScreen();
    expect(within(screen.getByRole('button', { name: 'المشرف خالد' })).getByText('بلا مجموعة')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'مشرف جديد' }));
    await fireEvent.changeText(screen.getByLabelText('الاسم'), 'علي');
    await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), 'ali@x.com');
    await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), '123');
    await fireEvent.press(screen.getByRole('button', { name: 'إنشاء' }));
    expect(await screen.findByText('كلمة المرور 8 أحرف على الأقل.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), '12345678');
    await fireEvent.press(screen.getByRole('button', { name: 'إنشاء' }));
    expect(await screen.findByText('تم إنشاء الحساب.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'POST')!.body).toEqual({ fullName: 'علي', email: 'ali@x.com', password: '12345678' });
  });

  it('deactivates after confirming, sets features, and resets the device', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin()]),
      'PATCH /super-admin/admins/a1/toggle-active': () => ok(true),
      'PATCH /super-admin/admins/a1/features': ({ body }) => ok(body),
      'POST /super-admin/admins/a1/reset-device': () => ok(true),
    });
    await renderSignedIn(<AdminsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المشرف منى المشرفة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إيقاف الحساب' }));
    await fireEvent.press(lastConfirm('إيقاف'));
    expect(await screen.findByText('تم إيقاف الحساب.')).toBeOnTheScreen();

    await fireEvent(screen.getByRole('switch', { name: 'التشييك' }), 'valueChange', true);
    await waitFor(() => expect(calls(fetchMock).find((r) => r.path?.endsWith('/features'))?.body).toEqual({ canRecord: true, canCheck: true }));

    await fireEvent.press(screen.getByRole('button', { name: 'إعادة تعيين الجهاز' }));
    await fireEvent.press(lastConfirm('إعادة التعيين'));
    expect(await screen.findByText('تمت إعادة تعيين الجهاز.')).toBeOnTheScreen();
  });

  it('extends the subscription by quick months with a preview, or makes it unlimited', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/admins': () => page([admin({ subscriptionExpiresAt: '2099-01-10T10:00:00Z' })]),
      'PUT /super-admin/admins/a1/subscription': () => ok('2099-04-10T10:00:00Z', 'تم تحديث الاشتراك.'),
    });
    await renderSignedIn(<AdminsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المشرف منى المشرفة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'الاشتراك' }));
    await fireEvent.press(screen.getByRole('radio', { name: '+3 شهر' }));
    expect(screen.getByText(/الانتهاء الجديد: .*2099/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ الاشتراك' }));
    expect(await screen.findByText('تم تحديث الاشتراك.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ months: 3 });
  });

  it('refuses an exact date in the past', async () => {
    routeFetch({ 'GET /super-admin/admins': () => page([admin()]) });
    await renderSignedIn(<AdminsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المشرف منى المشرفة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'الاشتراك' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'تاريخ محدد' }));
    await fireEvent.changeText(screen.getByLabelText('التاريخ (سنة-شهر-يوم)'), '2020-01-01');
    await fireEvent.changeText(screen.getByLabelText('الوقت (ساعة:دقيقة)'), '10:00');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ الاشتراك' }));
    expect(await screen.findByText('تاريخ الانتهاء لازم يكون في المستقبل.')).toBeOnTheScreen();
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
    expect(await screen.findByLabelText('الكل: 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('بدون مجموعة: 1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'اشتراك منتهٍ' }));
    expect(screen.getByRole('button', { name: 'المستخدم منى' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'المستخدم سارة' })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'الكل' }));
    await fireEvent.changeText(screen.getByPlaceholderText('بحث بالاسم أو البريد أو المجموعة'), 'جدة');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'المستخدم سارة' })).toBeNull());
    expect(screen.getByRole('button', { name: 'المستخدم منى' })).toBeOnTheScreen();
  });

  it('filters by a group picked from the lookup', async () => {
    routeFetch({
      'GET /super-admin/users': () => page(users),
      'GET /LookUp/groups': () => ok([{ id: 'g2', name: 'جدة' }]),
    });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'كل المجموعات' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'جدة' }));
    expect(await screen.findByRole('button', { name: 'المستخدم منى' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'المستخدم سارة' })).toBeNull();
  });

  it('creates a user in a group with permissions', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'GET /LookUp/groups': () => ok([{ id: 'g2', name: 'جدة' }]),
      'POST /super-admin/users': ({ body }) => ok(user({ id: 'u9', ...(body as object) })),
    });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'مستخدم جديد' }));
    await fireEvent.changeText(screen.getByLabelText('الاسم'), 'ريم');
    await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), 'reem@x.com');
    await fireEvent.changeText(screen.getByLabelText('كلمة المرور'), '12345678');
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار مجموعة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'جدة' }));
    await fireEvent(screen.getByRole('switch', { name: 'رفع ملفات البيانات' }), 'valueChange', true);
    await fireEvent.press(screen.getByRole('button', { name: 'إنشاء' }));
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
      'GET /LookUp/groups': () => ok([{ id: 'g2', name: 'جدة' }]),
      'PATCH /super-admin/users/u1/assign-group': () => ok(true),
      'DELETE /super-admin/users/u1/group': () => ok(true),
    });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المستخدم سارة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'نقل إلى مجموعة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'جدة' }));
    expect(await screen.findByText('تم نقل المستخدم إلى «جدة».')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.path === '/super-admin/users/u1/assign-group')!.body).toEqual({ groupId: 'g2' });

    await fireEvent.press(screen.getByRole('button', { name: 'إزالة من المجموعة' }));
    await fireEvent.press(lastConfirm('إزالة'));
    expect(await screen.findByText('أُزيل المستخدم من المجموعة.')).toBeOnTheScreen();
  });

  it('sets the row limit only for a user without a group', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'PUT /super-admin/users/u2/data-row-limit': ({ body }) => ok((body as { maxRows: number | null }).maxRows),
    });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المستخدم سارة' }));
    expect(await screen.findByText('حد صفوف البيانات يُحدد على مستوى المجموعة.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));

    await fireEvent.press(await screen.findByRole('button', { name: 'المستخدم خالد' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حد صفوف البيانات' }));
    await fireEvent(screen.getByRole('switch', { name: 'بلا حد' }), 'valueChange', false);
    await fireEvent.changeText(screen.getByLabelText('الحد الأقصى للصفوف'), '5000');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ الحد' }));
    expect(await screen.findByText('تم تحديث الحد.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ maxRows: 5000 });
  });

  it('deletes a user after confirming and reports the transfer', async () => {
    routeFetch({
      'GET /super-admin/users': () => page(users),
      'DELETE /super-admin/users/u1': () => ok({ transferredDataFiles: 2, transferredCheckFiles: 1, transferredToAdminName: 'منى المشرفة' }),
    });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المستخدم سارة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'حذف المستخدم' }));
    await fireEvent.press(lastConfirm('حذف'));
    expect(await screen.findByText('حُذف المستخدم. نُقل 2 ملف بيانات و1 ملف تشييك إلى منى المشرفة.')).toBeOnTheScreen();
  });

  it('edits a user with an optional new password', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/users': () => page(users),
      'PUT /super-admin/users/u1': ({ body }) => ok(user(body as Record<string, unknown>)),
    });
    await renderSignedIn(<UsersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المستخدم سارة' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'تعديل البيانات' }));
    await fireEvent.changeText(screen.getByLabelText('الاسم'), 'سارة علي');
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('تم حفظ البيانات.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'PUT')!.body).toEqual({ fullName: 'سارة علي', email: 'sara@x.com' });
  });
});

describe('GroupsScreen', () => {
  it('counts groups, creates one with an admin, and refuses deleting a group with members', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group(), group({ id: 'g2', name: 'جدة', adminId: null, adminName: null, isActive: false, membersCount: 0 })]),
      'GET /LookUp/admins': () => ok([{ id: 'a5', name: 'علي' }]),
      'POST /super-admin/groups': ({ body }) => ok(group({ id: 'g3', ...(body as object) })),
      'GET /super-admin/users': () => page([user()]),
    });
    await renderSignedIn(<GroupsScreen />);
    expect(await screen.findByLabelText('بدون مشرف: 1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'بدون مشرف' }));
    expect(screen.queryByRole('button', { name: 'المجموعة الرياض' })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'الكل' }));

    await fireEvent.press(screen.getByRole('button', { name: 'مجموعة جديدة' }));
    await fireEvent.changeText(screen.getByLabelText('اسم المجموعة'), 'الدمام');
    await fireEvent.press(screen.getByRole('button', { name: 'إنشاء' }));
    expect(await screen.findByText('اختر مشرف المجموعة.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'اختيار مشرف' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'علي' }));
    await fireEvent.press(screen.getByRole('button', { name: 'إنشاء' }));
    expect(await screen.findByText('تم إنشاء المجموعة.')).toBeOnTheScreen();
    expect(calls(fetchMock).find((r) => r.method === 'POST')!.body).toEqual({ name: 'الدمام', adminId: 'a5' });

    await fireEvent.press(screen.getByRole('button', { name: 'المجموعة الرياض' }));
    expect(await screen.findByText('سارة')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'حذف المجموعة' })).toBeDisabled();
    expect(screen.getByText('لا تُحذف المجموعة إلا وهي فارغة.')).toBeOnTheScreen();
  });

  it('adds and removes members from the group details', async () => {
    const fetchMock = routeFetch({
      'GET /super-admin/groups': () => page([group()]),
      'GET /super-admin/users': () => page([user()]),
      'GET /LookUp/users': () => ok([{ id: 'u7', name: 'ريم' }]),
      'PATCH /super-admin/users/u7/assign-group': () => ok(true),
      'DELETE /super-admin/users/u1/group': () => ok(true),
    });
    await renderSignedIn(<GroupsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المجموعة الرياض' }));
    await screen.findByText('سارة');
    expect(calls(fetchMock).find((r) => r.path === '/super-admin/users')!.query.get('groupId')).toBe('g1');

    await fireEvent.press(screen.getByRole('button', { name: 'إضافة عضو' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'ريم' }));
    expect(await screen.findByText('أُضيف «ريم» إلى المجموعة.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'إزالة سارة' }));
    await fireEvent.press(lastConfirm('إزالة'));
    expect(await screen.findByText('أُزيل المستخدم من المجموعة.')).toBeOnTheScreen();
  });

  it('deactivates a group after confirming and shows server errors', async () => {
    routeFetch({
      'GET /super-admin/groups': () => page([group({ membersCount: 0 })]),
      'GET /super-admin/users': () => page([]),
      'PATCH /super-admin/groups/g1/toggle-active': () => ok(true),
      'DELETE /super-admin/groups/g1': () => fail(409, 'الجروب اتضاف له أعضاء، حاول تاني.'),
    });
    await renderSignedIn(<GroupsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'المجموعة الرياض' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إيقاف المجموعة' }));
    expect(screen.getByText(/لا يستطيع أعضاؤها الدخول/)).toBeOnTheScreen();
    await fireEvent.press(lastConfirm('إيقاف'));
    expect(await screen.findByText('تم إيقاف المجموعة.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'حذف المجموعة' }));
    await fireEvent.press(lastConfirm('حذف'));
    expect(await screen.findByText('الجروب اتضاف له أعضاء، حاول تاني.')).toBeOnTheScreen();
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
    expect(await screen.findByText('1 نشطة من 2')).toBeOnTheScreen();
    expect(screen.getByText('1 نشط من 1')).toBeOnTheScreen();
    expect(screen.getByText('1 نشط من 2')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeOnTheScreen();
  });
});
