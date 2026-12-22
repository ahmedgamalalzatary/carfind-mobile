import {
  accountProblem,
  atTime,
  broadcastFrom,
  exactDateProblem,
  filterGroups,
  filterUsers,
  groupKpis,
  monthDays,
  monthsLabel,
  rowLimitFrom,
  subscriptionPreview,
  subscriptionState,
  subscriptionText,
  userGroups,
  userKpis,
  type GroupRow,
  type UserRow,
} from '@/features/superadmin/rules';

const NOW = new Date('2026-12-05T10:00:00Z');

const user = (overrides: Partial<UserRow> = {}): UserRow => ({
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

const group = (overrides: Partial<GroupRow> = {}): GroupRow => ({
  id: 'g1',
  name: 'الرياض',
  isActive: true,
  adminId: 'a1',
  adminName: 'المشرف',
  membersCount: 3,
  createdAt: '2026-11-01T00:00:00Z',
  maxDataFileRows: null,
  ...overrides,
});

describe('broadcastFrom', () => {
  it('needs a message, and leaves an empty title to the server', () => {
    expect(broadcastFrom('عنوان', '  \n ')).toEqual({ problem: 'اكتب نص الإشعار.' });
    expect(broadcastFrom('  ', ' صيانة الليلة ')).toEqual({ body: { message: 'صيانة الليلة' } });
    expect(broadcastFrom(' تنبيه ', 'صيانة')).toEqual({ body: { title: 'تنبيه', message: 'صيانة' } });
  });

  it("keeps to the server's lengths", () => {
    expect(broadcastFrom('ع'.repeat(200), 'ن'.repeat(1000))).toHaveProperty('body');
    expect(broadcastFrom('ع'.repeat(201), 'ن')).toEqual({ problem: 'عنوان الإشعار لا يزيد عن 200 حرف.' });
    expect(broadcastFrom('', 'ن'.repeat(1001))).toEqual({ problem: 'نص الإشعار لا يزيد عن 1000 حرف.' });
  });
});

describe('userGroups', () => {
  it('names each group the users are in once, the largest first', () => {
    const inJeddah = { groupId: 'g2', groupName: 'جدة' };
    expect(userGroups([user(), user(inJeddah), user(inJeddah), user({ groupId: null, groupName: null })])).toEqual([
      { id: 'g2', name: 'جدة', count: 2 },
      { id: 'g1', name: 'الرياض', count: 1 },
    ]);
  });
});

describe('super admin rules', () => {
  it('checks account forms like the server', () => {
    expect(accountProblem({ fullName: '', email: 'a@b.co', password: 'x'.repeat(8) }, true)).toBe('الاسم مطلوب.');
    expect(accountProblem({ fullName: 'س', email: 'bad', password: 'x'.repeat(8) }, true)).toBe('البريد الإلكتروني غير صالح.');
    expect(accountProblem({ fullName: 'س', email: 'a@b.co', password: '1234567' }, true)).toBe('كلمة المرور 8 أحرف على الأقل.');
    expect(accountProblem({ fullName: 'س', email: 'a@b.co', password: '' }, true)).toBe('كلمة المرور 8 أحرف على الأقل.');
    expect(accountProblem({ fullName: 'س', email: 'a@b.co', password: '' }, false)).toBeNull();
    expect(accountProblem({ fullName: 'س', email: 'a@b.co', password: '123' }, false)).toBe('كلمة المرور 8 أحرف على الأقل.');
  });

  it('previews months from the current expiry while valid, else from now', () => {
    expect(subscriptionPreview('2027-01-10T10:00:00Z', 2, NOW).toISOString()).toBe('2027-03-10T10:00:00.000Z');
    expect(subscriptionPreview('2026-11-01T10:00:00Z', 1, NOW).toISOString()).toBe('2027-01-05T10:00:00.000Z');
    expect(subscriptionPreview(null, 12, NOW).toISOString()).toBe('2027-12-05T10:00:00.000Z');
    expect(subscriptionPreview('2027-01-31T10:00:00Z', 1, NOW).toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });

  it('describes a subscription and checks an exact date', () => {
    expect(subscriptionText(null, NOW)).toBe('غير محدود');
    expect(subscriptionText('2026-12-01T00:00:00Z', NOW)).toMatch(/^منتهي/);
    expect(subscriptionText('2027-01-01T00:00:00Z', NOW)).toMatch(/^حتى/);
    expect(exactDateProblem(new Date('2026-12-05T09:00:00Z'), NOW)).toBe('تاريخ الانتهاء لازم يكون في المستقبل.');
    expect(exactDateProblem(new Date('2026-12-06T09:00:00Z'), NOW)).toBeNull();
  });

  it('says in short how a subscription stands', () => {
    expect(subscriptionState(null, NOW)).toEqual({ kind: 'unlimited', text: 'غير محدود' });
    expect(subscriptionState('2026-12-01T00:00:00Z', NOW)).toEqual({ kind: 'expired', text: 'منتهٍ' });
    expect(subscriptionState('2027-02-04T12:00:00Z', NOW)).toEqual({ kind: 'active', text: 'حتى 2027/02/04' });
    expect(subscriptionState('2026-12-08T12:00:00Z', NOW).kind).toBe('endingSoon');
  });

  it('names the quick months as they are said', () => {
    expect([1, 2, 3, 6, 12].map(monthsLabel)).toEqual(['+ شهر واحد', '+ شهرين', '+ 3 أشهر', '+ 6 أشهر', '+ سنة كاملة']);
  });

  it('lays a month out in weeks that start on Saturday', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const days = monthDays(2026, 11);
    expect(days.slice(0, 5)).toEqual([null, null, null, 1, 2]);
    expect(days.at(-1)).toBe(31);
    // February 2027 starts on a Monday; 2028 is a leap year.
    expect(monthDays(2027, 1).filter(Boolean)).toHaveLength(28);
    expect(monthDays(2028, 1).filter(Boolean)).toHaveLength(29);
  });

  it('puts a 12-hour time on a day, midnight and noon included', () => {
    const at = (hour: number, minute: number, pm: boolean) => {
      const d = atTime(new Date(2027, 0, 31), { hour, minute, pm });
      return [d.getDate(), d.getHours(), d.getMinutes()];
    };
    expect(at(12, 0, false)).toEqual([31, 0, 0]);
    expect(at(12, 30, true)).toEqual([31, 12, 30]);
    expect(at(11, 59, true)).toEqual([31, 23, 59]);
    expect(at(9, 5, false)).toEqual([31, 9, 5]);
  });

  it('filters users and counts them', () => {
    const users = [
      user(),
      user({ id: 'u2', fullName: 'خالد', isActive: false, groupId: null, groupName: null }),
      user({ id: 'u3', fullName: 'منى', email: 'mona@x.com', subscriptionExpiresAt: '2026-12-01T00:00:00Z', groupId: 'g2', groupName: 'جدة' }),
    ];
    expect(filterUsers(users, { filter: 'active', groupId: null, search: '' }, NOW).map((u) => u.id)).toEqual(['u1', 'u3']);
    expect(filterUsers(users, { filter: 'disabled', groupId: null, search: '' }, NOW).map((u) => u.id)).toEqual(['u2']);
    expect(filterUsers(users, { filter: 'noGroup', groupId: null, search: '' }, NOW).map((u) => u.id)).toEqual(['u2']);
    expect(filterUsers(users, { filter: 'expired', groupId: null, search: '' }, NOW).map((u) => u.id)).toEqual(['u3']);
    expect(filterUsers(users, { filter: 'all', groupId: 'g2', search: '' }, NOW).map((u) => u.id)).toEqual(['u3']);
    expect(filterUsers(users, { filter: 'all', groupId: null, search: 'جدة' }, NOW).map((u) => u.id)).toEqual(['u3']);
    expect(filterUsers(users, { filter: 'all', groupId: null, search: 'MONA' }, NOW).map((u) => u.id)).toEqual(['u3']);
    expect(userKpis(users, NOW)).toEqual({ total: 3, active: 2, disabled: 1, noGroup: 1, expired: 1 });
  });

  it('filters groups and counts them', () => {
    const groups = [group(), group({ id: 'g2', name: 'جدة', isActive: false, adminId: null, adminName: '' })];
    expect(filterGroups(groups, 'noAdmin', '').map((g) => g.id)).toEqual(['g2']);
    expect(filterGroups(groups, 'all', 'المشرف').map((g) => g.id)).toEqual(['g1']);
    expect(groupKpis(groups)).toEqual({ total: 2, active: 1, disabled: 1, noAdmin: 1, members: 6 });
  });

  it('reads a row limit', () => {
    expect(rowLimitFrom('', true)).toEqual({ value: null });
    expect(rowLimitFrom('5000', false)).toEqual({ value: 5000 });
    expect(rowLimitFrom('0', false)).toEqual({ value: 0 });
    expect(rowLimitFrom('-1', false)).toEqual({ problem: 'الحد لازم يكون رقماً صحيحاً صفراً أو أكثر.' });
    expect(rowLimitFrom('abc', false)).toEqual({ problem: 'الحد لازم يكون رقماً صحيحاً صفراً أو أكثر.' });
  });
});
