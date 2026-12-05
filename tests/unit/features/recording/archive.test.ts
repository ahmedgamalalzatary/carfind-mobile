import { archiveDefaultName, filterArchive, type ArchiveRow } from '@/features/recording/archive';

const row = (overrides: Partial<ArchiveRow> = {}): ArchiveRow => ({
  id: 1,
  normalizedPlate: 'ابج1234',
  rawPlate: 'ا ب ج 1234',
  notes: null,
  vehicleType: 'كامري',
  district: 'السليمانية',
  street: 'التحلية',
  recordedAt: '2026-12-05T08:00:00',
  locationLink: null,
  recorderName: 'خالد',
  sourceSessionId: 's1',
  appendedToDataFileId: null,
  isMatched: false,
  ...overrides,
});

describe('filterArchive', () => {
  const rows = [row(), row({ id: 2, normalizedPlate: 'سصع99', isMatched: true, notes: 'أمام البنك', street: 'العليا' })];

  it('searches plate, place, recorder, notes and type', () => {
    expect(filterArchive(rows, 'س ص ع', 'all').map((r) => r.id)).toEqual([2]);
    expect(filterArchive(rows, 'البنك', 'all').map((r) => r.id)).toEqual([2]);
    expect(filterArchive(rows, 'التحلية', 'all').map((r) => r.id)).toEqual([1]);
    expect(filterArchive(rows, 'خالد', 'all')).toHaveLength(2);
  });

  it('filters wanted and clean', () => {
    expect(filterArchive(rows, '', 'matched').map((r) => r.id)).toEqual([2]);
    expect(filterArchive(rows, '', 'clean').map((r) => r.id)).toEqual([1]);
  });
});

it('suggests a dated name for a new data file', () => {
  expect(archiveDefaultName(new Date(2026, 11, 5))).toBe('أرشيف تسجيلات 2026-12-05');
});
