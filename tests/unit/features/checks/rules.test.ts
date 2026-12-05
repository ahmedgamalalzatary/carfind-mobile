import {
  convertDefaultName,
  editRowProblem,
  filterPlates,
  filterSessions,
  matchesPlate,
  SESSION_STATUS,
  type CheckRow,
  type CheckSessionSummary,
} from '@/features/checks/rules';

const session = (overrides: Partial<CheckSessionSummary> = {}): CheckSessionSummary => ({
  id: 's1',
  displayName: 'شارع التحلية',
  recorderName: 'خالد',
  status: 'Completed',
  totalPlates: 10,
  matchedCount: 2,
  unmatchedCount: 8,
  startedAt: '2026-12-05T08:00:00',
  endedAt: '2026-12-05T08:30:00',
  ...overrides,
});

const row = (overrides: Partial<CheckRow> = {}): CheckRow => ({
  id: 1,
  normalizedPlate: 'ابج1234',
  locationLink: null,
  checkedAt: '2026-12-05T08:10:00',
  district: 'الملز',
  street: 'التحلية',
  recorderName: 'خالد',
  vehicleType: 'كامري',
  isMatched: false,
  ...overrides,
});

describe('SESSION_STATUS', () => {
  it('names every server status in Arabic', () => {
    expect(SESSION_STATUS.Completed.label).toBe('مكتملة');
    expect(SESSION_STATUS.Recording.label).toBe('قيد التسجيل');
    expect(SESSION_STATUS.Failed.label).toBe('فشلت / منقطعة');
    expect(Object.keys(SESSION_STATUS)).toEqual(['Pending', 'Recording', 'Uploading', 'Processing', 'Completed', 'Failed', 'Cancelled']);
  });
});

describe('matchesPlate', () => {
  it('finds a plate however the search is typed', () => {
    expect(matchesPlate('ابج1234', 'أ ب ج')).toBe(true);
    expect(matchesPlate('ابج1234', '١٢٣')).toBe(true);
    expect(matchesPlate('ابج1234', 'ج 12')).toBe(true);
    expect(matchesPlate('ابج1234', 'د')).toBe(false);
  });
});

describe('filterSessions', () => {
  it('searches the name and the recorder', () => {
    const list = [session(), session({ id: 's2', displayName: 'حي النرجس', recorderName: 'سالم' })];
    expect(filterSessions(list, 'نرجس').map((s) => s.id)).toEqual(['s2']);
    expect(filterSessions(list, 'خالد').map((s) => s.id)).toEqual(['s1']);
    expect(filterSessions(list, '  ')).toHaveLength(2);
  });
});

describe('filterPlates', () => {
  const rows = [row(), row({ id: 2, normalizedPlate: 'سصع99', isMatched: true, street: 'العليا', recorderName: 'سالم' })];

  it('filters wanted and clean', () => {
    expect(filterPlates(rows, '', 'matched').map((r) => r.id)).toEqual([2]);
    expect(filterPlates(rows, '', 'clean').map((r) => r.id)).toEqual([1]);
    expect(filterPlates(rows, '', 'all')).toHaveLength(2);
  });

  it('searches plate, street, district and recorder', () => {
    expect(filterPlates(rows, 'س ص', 'all').map((r) => r.id)).toEqual([2]);
    expect(filterPlates(rows, 'العليا', 'all').map((r) => r.id)).toEqual([2]);
    expect(filterPlates(rows, 'الملز', 'all').map((r) => r.id)).toEqual([1, 2]);
    expect(filterPlates(rows, 'سالم', 'all').map((r) => r.id)).toEqual([2]);
  });
});

describe('editRowProblem', () => {
  const ok = { plate: 'ا ب ج 1234', vehicleType: '', district: '', street: '', recorderName: '', wholeSession: false };

  it('needs a readable plate', () => {
    expect(editRowProblem({ ...ok, plate: '' })).toBe('أدخل رقم اللوحة.');
    expect(editRowProblem({ ...ok, plate: 'ابج' })).toBe('أدخل أرقام اللوحة.');
    expect(editRowProblem(ok)).toBeNull();
  });

  it('needs district and street to apply them to the whole session (as the server)', () => {
    expect(editRowProblem({ ...ok, wholeSession: true, district: 'الملز' })).toBe('أدخل الحي والشارع لتطبيقهما على الجلسة كاملة.');
    expect(editRowProblem({ ...ok, wholeSession: true, district: 'الملز', street: 'التحلية' })).toBeNull();
  });

  it('keeps the server lengths', () => {
    expect(editRowProblem({ ...ok, recorderName: 'م'.repeat(201) })).toBe('اسم المسجل 200 حرف على الأكثر.');
  });
});

describe('convertDefaultName', () => {
  it('names the new data file with the date', () => {
    expect(convertDefaultName(new Date(2026, 11, 5))).toBe('لوحات تشييك 2026-12-05');
  });
});
