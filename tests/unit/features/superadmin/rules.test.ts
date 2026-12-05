import {
  accountProblem,
  exactDateProblem,
  filterGroups,
  filterUsers,
  groupKpis,
  rowLimitFrom,
  subscriptionPreview,
  subscriptionText,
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
