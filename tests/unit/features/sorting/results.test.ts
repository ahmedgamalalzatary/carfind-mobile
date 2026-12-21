import {
  canEditRecord,
  cellValue,
  duplicateColor,
  filterResultRows,
  jobStats,
  locationUrl,
  matchedPlates,
  opensAtStart,
  recordEditFrom,
  resultColumns,
  resultsCopyText,
  searchGroups,
  totalPages,
  type JobResults,
  type ResultRow,
} from '@/features/sorting/results';

const row = (overrides: Partial<ResultRow> = {}): ResultRow => ({
  matchResultId: 1,
  historicalPlateId: 10,
  normalizedPlate: 'ابج1234',
  rawPlate: 'ا ب ج 1234',
  colorIndex: null,
  dataColumns: { VehicleType: 'كامري', District: 'السليمانية' },
  referralColumns: { اللون: 'أبيض' },
  ...overrides,
});

const results = (overrides: Partial<JobResults> = {}): JobResults => ({
  selectedHistoricalColumns: ['VehicleType', 'District'],
  selectedReferralColumns: ['اللون'],
  groups: [
    { dataFileId: 'f1', dataFileName: 'الملز.xlsx', sortOrder: 1, rows: [row()] },
    { dataFileId: 'f2', dataFileName: 'العليا.xlsx', sortOrder: 2, rows: [row({ matchResultId: 2, normalizedPlate: 'سصع99', dataColumns: { District: 'الورود' } })] },
  ],
  ...overrides,
});

describe('results', () => {
  it('orders the columns: data first, then referral, with Arabic labels', () => {
    const columns = resultColumns(results());
    expect(columns.map((c) => c.label)).toEqual(['نوع السيارة', 'الحي', 'اللون']);
    expect(cellValue(row(), columns[0]!)).toBe('كامري');
    expect(cellValue(row(), columns[2]!)).toBe('أبيض');
  });

  it('searches plates and values', () => {
    const rows = results().groups.flatMap((g) => g.rows);
    expect(filterResultRows(rows, 'س ص ع').map((r) => r.matchResultId)).toEqual([2]);
    expect(filterResultRows(rows, 'أبيض')).toHaveLength(2);
    expect(filterResultRows(rows, 'الورود').map((r) => r.matchResultId)).toEqual([2]);
  });

  it('keeps only the data files that have rows to show', () => {
    const { groups } = results();
    expect(searchGroups(groups, '').map((g) => g.dataFileName)).toEqual(['الملز.xlsx', 'العليا.xlsx']);
    expect(searchGroups(groups, 'الورود').map((g) => g.dataFileName)).toEqual(['العليا.xlsx']);
    expect(searchGroups([{ ...groups[0]!, rows: [] }, groups[1]!], '').map((g) => g.dataFileId)).toEqual(['f2']);
  });

  it('counts a plate found in two data files once', () => {
    expect(matchedPlates(results())).toBe(2);
    expect(matchedPlates(results({ groups: [{ dataFileId: 'f1', dataFileName: 'x', sortOrder: 1, rows: [row(), row({ matchResultId: 3 })] }] }))).toBe(1);
  });

  it('opens up to four data files at the start, only the first three of a longer list', () => {
    expect([0, 1, 2, 3].map((i) => opensAtStart(i, 4))).toEqual([true, true, true, true]);
    expect([0, 1, 2, 3, 4].map((i) => opensAtStart(i, 5))).toEqual([true, true, true, false, false]);
  });

  it('copies the results as the users asked: by data file, one record after another', () => {
    const full = row({
      dataColumns: {
        VehicleType: 'كامري',
        District: 'الملز',
        Street: 'الستين',
        Notes: 'أمام المسجد',
        Location: 'https://maps.google.com/?q=1,2',
        RecordedAt: '2026/12/01',
        RecorderName: 'خالد',
      },
    });
    const noLink = row({ normalizedPlate: 'سصع99', dataColumns: { District: 'الورود', Location: '24.7,46.6' }, referralColumns: {} });
    expect(
      resultsCopyText(
        results({
          groups: [
            { dataFileId: 'f1', dataFileName: 'الملز.xlsx', sortOrder: 1, rows: [full, noLink] },
            { dataFileId: 'f2', dataFileName: '', sortOrder: 2, rows: [noLink] },
          ],
        }),
      ),
    ).toBe(
      [
        '### الملز.xlsx',
        '',
        'ابج1234 \\ أمام المسجد \\ الستين \\ الملز',
        'https://maps.google.com/?q=1,2',
        '2026/12/01 \\ خالد \\ كامري \\ أبيض',
        '────────────',
        'سصع99 \\ الورود \\ 24.7,46.6',
        '',
        '### ملف بيانات',
        '',
        'سصع99 \\ الورود \\ 24.7,46.6',
      ].join('\n'),
    );
  });

  it('colours duplicates with the report palette', () => {
    expect(duplicateColor(null)).toBeNull();
    expect(duplicateColor(0)).toBe('#D5BDAF');
    expect(duplicateColor(11)).toBe('#D5BDAF');
  });

  it('allows editing a record only when the job shows every data column', () => {
    expect(canEditRecord(results())).toBe(false);
    expect(
      canEditRecord(results({ selectedHistoricalColumns: ['VehicleType', 'Notes', 'Location', 'Street', 'District', 'RecordedAt', 'RecorderName'] })),
    ).toBe(true);
    expect(recordEditFrom(row())).toMatchObject({ rawPlate: 'ا ب ج 1234', VehicleType: 'كامري', Notes: '' });
  });

  it('opens a location given as a link or as coordinates', () => {
    expect(locationUrl('https://maps.google.com/?q=1,2')).toBe('https://maps.google.com/?q=1,2');
    expect(locationUrl(' 24.71, 46.67 ')).toBe('https://www.google.com/maps?q=24.71,46.67');
    expect(locationUrl('عند المسجد')).toBeNull();
    expect(locationUrl(null)).toBeNull();
  });

  it('counts pages and the stats strip', () => {
    expect(totalPages(41, 20)).toBe(3);
    expect(totalPages(0, 20)).toBe(1);
    const job = { id: 'a', filterType: 'New', sourceType: 'DirectPaste', skippedPlatesCount: 0, matchedPlatesCount: 2, unmatchedPlatesCount: 0, createdAt: '' } as const;
    expect(jobStats([{ ...job, status: 'Processing', totalReferralPlates: 5 }, { ...job, status: 'Completed', totalReferralPlates: 7 }])).toEqual({ processing: 1, plates: 12, matched: 4 });
  });
});
