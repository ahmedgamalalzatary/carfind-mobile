import {
  audioFileProblem,
  countRecordings,
  filterRecordedPlates,
  filterRecordings,
  isWeakFix,
  countdownBuzz,
  missingInfo,
  RECORDING_STATUS,
  recordingInfoProblem,
  timerCue,
  uploadDoneMessage,
  type RecordedPlate,
  type RecordingSummary,
} from '@/features/recording/rules';

const summary = (overrides: Partial<RecordingSummary> = {}): RecordingSummary => ({
  id: 'r1',
  displayName: 'شارع التحلية',
  status: 'Completed',
  durationSeconds: 120,
  totalGpsPoints: 40,
  totalPlates: 10,
  matchedCount: 2,
  unmatchedCount: 8,
  isRecord: true,
  startedAt: '2026-12-05T08:00:00',
  ...overrides,
});

const plate = (overrides: Partial<RecordedPlate> = {}): RecordedPlate => ({
  id: 1,
  normalizedPlate: 'ابج1234',
  notes: null,
  vehicleType: null,
  street: 'التحلية',
  district: 'السليمانية',
  recordedAt: '2026-12-05T08:01:00',
  locationLink: null,
  recorderName: 'خالد',
  isMatched: false,
  bankName: null,
  vehicleTypeInCheckFile: null,
  ...overrides,
});

describe('recordingInfoProblem', () => {
  const info = { recorderName: 'خالد', district: 'السليمانية', street: 'التحلية', excelSheetName: '' };

  it('needs the recorder, the district and the street', () => {
    expect(recordingInfoProblem(info)).toBeNull();
    expect(recordingInfoProblem({ ...info, recorderName: ' ' })).toBe('اكتب اسم المسجل.');
    expect(recordingInfoProblem({ ...info, district: '' })).toBe('اكتب الحي.');
    expect(recordingInfoProblem({ ...info, street: '' })).toBe('اكتب الشارع الحالي.');
  });

  it('keeps to the lengths the server stores', () => {
    expect(recordingInfoProblem({ ...info, street: 'ش'.repeat(151) })).toBe('الشارع أطول من 150 حرفاً.');
    expect(recordingInfoProblem({ ...info, excelSheetName: 'ب'.repeat(151) })).toBe('اسم ورقة Excel أطول من 150 حرفاً.');
  });
});

describe('statuses', () => {
  it('reads each server status the way the contract names it', () => {
    expect(RECORDING_STATUS.Completed.label).toBe('تم');
    expect(RECORDING_STATUS.Processing.label).toBe('جارٍ التفريغ');
    expect(RECORDING_STATUS.Failed.label).toBe('فشل');
    expect(RECORDING_STATUS.Recording.label).toBe('قيد الانتظار');
  });

  it('counts and filters by group, and searches by name', () => {
    const list = [
      summary({ id: '1', status: 'Completed' }),
      summary({ id: '2', status: 'Processing', displayName: 'طريق الملك' }),
      summary({ id: '3', status: 'Recording' }),
      summary({ id: '4', status: 'Failed' }),
    ];
    expect(countRecordings(list)).toEqual({ all: 4, completed: 1, pending: 2, failed: 1 });
    expect(filterRecordings(list, '', 'pending').map((r) => r.id)).toEqual(['2', '3']);
    expect(filterRecordings(list, 'الملك', 'all').map((r) => r.id)).toEqual(['2']);
  });
});

describe('filterRecordedPlates', () => {
  it('searches plate, district and street', () => {
    const rows = [plate({ id: 1 }), plate({ id: 2, normalizedPlate: 'سصع99', street: 'العليا', district: 'الورود' })];
    expect(filterRecordedPlates(rows, 'س ص ع').map((r) => r.id)).toEqual([2]);
    expect(filterRecordedPlates(rows, 'الورود').map((r) => r.id)).toEqual([2]);
    expect(filterRecordedPlates(rows, 'التحلية').map((r) => r.id)).toEqual([1]);
    expect(filterRecordedPlates(rows, '')).toHaveLength(2);
  });
});

describe('isWeakFix', () => {
  it('warns when the accuracy is worse than 25 m or unknown', () => {
    expect(isWeakFix(10)).toBe(false);
    expect(isWeakFix(25)).toBe(false);
    expect(isWeakFix(40)).toBe(true);
    expect(isWeakFix(null)).toBe(true);
  });
});

describe('timerCue', () => {
  it('is the last minute from 4:00, the countdown in the last 30 s, and over at 5:00', () => {
    expect(timerCue(239_000)).toBe('normal');
    expect(timerCue(240_000)).toBe('lastMinute');
    expect(timerCue(269_999)).toBe('lastMinute');
    expect(timerCue(270_000)).toBe('countdown');
    expect(timerCue(299_000)).toBe('countdown');
    expect(timerCue(300_000)).toBe('over');
  });
});

describe('countdownBuzz', () => {
  it('is every other second, then every second, then harder in the last five', () => {
    expect([29, 28, 17, 16].map(countdownBuzz)).toEqual([null, 'slow', null, 'slow']);
    expect([15, 14, 6].map(countdownBuzz)).toEqual(['steady', 'steady', 'steady']);
    expect([5, 1].map(countdownBuzz)).toEqual(['urgent', 'urgent']);
  });
});

describe('missingInfo', () => {
  it('names what is still empty', () => {
    expect(missingInfo({ recorderName: ' ', district: 'الملز', street: '', excelSheetName: '' })).toEqual(['اسم المسجل', 'الشارع']);
    expect(missingInfo({ recorderName: 'خالد', district: 'الملز', street: 'الستين', excelSheetName: '' })).toEqual([]);
  });
});

describe('audioFileProblem', () => {
  it('takes the formats and size the server takes', () => {
    expect(audioFileProblem('شارع.m4a', 1000)).toBeNull();
    expect(audioFileProblem('a.MP3', 1000)).toBeNull();
    expect(audioFileProblem('a.wav', null)).toBeNull();
    expect(audioFileProblem('a.flac', 1000)).toBe('صيغة غير مدعومة. المسموح: m4a, aac, mp3, wav, ogg');
    expect(audioFileProblem('a.m4a', 60_000_000)).toBe('الملف أكبر من 50 ميجابايت.');
  });
});

it('says how many plates came out', () => {
  expect(uploadDoneMessage(7)).toBe('تم تفريغ التسجيل بنجاح واستخراج 7 لوحة');
});
