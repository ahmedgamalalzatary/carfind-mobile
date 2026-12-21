import {
  columnsToSend,
  HISTORICAL_COLUMNS,
  incomingFileName,
  jobDoneMessage,
  parsePastedPlates,
  sheetDefaults,
  uploadJobFields,
  type SheetInfo,
} from '@/features/sorting/rules';

const sheet = (overrides: Partial<SheetInfo> = {}): SheetInfo => ({
  index: 0,
  name: 'الإحالة',
  rowCount: 120,
  headers: ['الرقم', 'اللوحة', 'اللون', null, 'الطراز'],
  suggestions: { plateColumnIndex: 1, colorColumnHeader: 'اللون', vehicleTypeColumnHeader: null, modelColumnHeader: 'الطراز' },
  headerRowIndex: 2,
  ...overrides,
});

describe('parsePastedPlates', () => {
  it('reads one plate per line or comma separated, without blanks or repeats', () => {
    const parsed = parsePastedPlates('ا ب ج 1234\n\n سصع99 ، ابج1234,د ر س 7\n');
    expect(parsed.plates).toEqual(['ا ب ج 1234', 'سصع99', 'د ر س 7']);
    expect(parsed.text).toBe('ا ب ج 1234\nسصع99\nد ر س 7');
  });

  it('is empty for blank text', () => {
    expect(parsePastedPlates('  \n , ').plates).toEqual([]);
  });
});

describe('sheetDefaults', () => {
  it('takes every sheet, the detected plate column, and the suggested referral columns that exist', () => {
    expect(sheetDefaults([sheet(), sheet({ index: 1, suggestions: { plateColumnIndex: null, colorColumnHeader: null, vehicleTypeColumnHeader: null, modelColumnHeader: null } })])).toEqual({
      selected: [0, 1],
      plateColumn: { 0: 1, 1: 0 },
      referralColumns: ['اللون', 'الطراز'],
    });
  });
});

describe('uploadJobFields', () => {
  it('writes the form the server binds: sheets, columns and the filter type', () => {
    const sheets = [sheet(), sheet({ index: 3, headerRowIndex: 0 })];
    expect(
      uploadJobFields({
        sheets,
        selected: [3],
        plateColumn: { 0: 1, 3: 4 },
        referralColumns: ['اللون'],
        historicalColumns: ['VehicleType', 'District'],
        filterType: 'New',
        password: ' سر ',
      }),
    ).toEqual({
      FilterType: 'New',
      Password: 'سر',
      'Sheets[0].SheetIndex': 3,
      'Sheets[0].PlateColumnIndex': 4,
      'Sheets[0].HeaderRowIndex': 0,
      'SelectedReferralColumns[0]': 'اللون',
      'SelectedHistoricalColumns[0]': 'VehicleType',
      'SelectedHistoricalColumns[1]': 'District',
    });
  });
});

it('lists the historical columns the server knows', () => {
  expect(HISTORICAL_COLUMNS.map((c) => c.value)).toEqual(['VehicleType', 'Notes', 'Location', 'Street', 'District', 'RecordedAt', 'RecorderName']);
});

it('sends the chosen columns in the server\'s order, and never none: the server reads none as all', () => {
  expect(columnsToSend(['District', 'VehicleType'])).toEqual(['VehicleType', 'District']);
  expect(columnsToSend([])).toEqual(['VehicleType']);
});

it('says how many matched', () => {
  expect(jobDoneMessage(3, 120)).toBe('اكتملت معالجة مهمة الفرز بنجاح! تم العثور على 3 لوحة مطابقة من أصل 120');
});

describe('incomingFileName', () => {
  it('keeps a spreadsheet name, or names it from its type', () => {
    expect(incomingFileName('content://x/document/1', 'إحالة.xlsx', null)).toBe('إحالة.xlsx');
    expect(incomingFileName('content://x/document/1', '1', 'text/csv')).toBe('ملف إحالة.csv');
    expect(incomingFileName('file:///inbox/%D8%A5.xls', null, null)).toBe('إ.xls');
    expect(incomingFileName('content://x/document/1', null, null)).toBe('ملف إحالة.xlsx');
  });
});
