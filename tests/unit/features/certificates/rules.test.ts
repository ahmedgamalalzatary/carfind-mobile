import {
  batchProgress,
  canManageDrive,
  CERTIFICATE_STATUS,
  certificateQuery,
  certificateTitle,
  editPayload,
  editProblem,
  editFormFrom,
  pdfFileName,
  type CertificateDetail,
} from '@/features/certificates/rules';
import { batchSortNote } from '@/features/sorting/rules';

const detail = (overrides: Partial<CertificateDetail> = {}): CertificateDetail => ({
  id: 'c1',
  fileName: 'شهادة 1.pdf',
  plateDisplay: 'ا ب ج 1234',
  normalizedPlate: 'ابج1234',
  make: 'تويوتا',
  model: 'كامري',
  color: 'أبيض',
  lessor: 'شركة',
  status: 'Extracted',
  needsReview: false,
  batchNo: 3,
  addedAt: '2026-12-05T10:00:00Z',
  driveCreatedAt: null,
  isRemovedFromDrive: false,
  provider: null,
  plateLetters: 'ابج',
  plateDigits: '1234',
  statusNote: null,
  isManuallyEdited: false,
  hasLocalCopy: false,
  parentFolderId: null,
  driveModifiedAt: null,
  fileSize: null,
  extractionAttempts: 1,
  extractedAt: null,
  ...overrides,
});

describe('certificate rules', () => {
  it('builds the list query for each filter', () => {
    expect(certificateQuery({ filter: 'all', search: '', includeIndexed: false, page: 2 }, 180)).toEqual({
      pageNumber: 2,
      pageSize: 20,
      scope: 'all',
    });
    expect(certificateQuery({ filter: 'today', search: ' ابج ', includeIndexed: true, page: 1 }, 180)).toEqual({
      pageNumber: 1,
      pageSize: 20,
      scope: 'today',
      tzOffsetMinutes: 180,
      searchTerm: 'ابج',
      includeHistorical: true,
    });
    expect(certificateQuery({ filter: 'extracted', search: '', includeIndexed: false, page: 1 }, 0)).toMatchObject({ status: 'Extracted' });
    expect(certificateQuery({ filter: 'batch', batchNo: 7, search: '', includeIndexed: false, page: 1 }, 0)).toMatchObject({ batchNo: 7 });
    expect(certificateQuery({ filter: 'batch', batchNo: null, search: '', includeIndexed: false, page: 1 }, 0)).toMatchObject({ scope: 'latest-batch' });
  });

  it('names every status and the plate', () => {
    expect(Object.keys(CERTIFICATE_STATUS)).toEqual(['Pending', 'Processing', 'Extracted', 'NeedsReview', 'Failed', 'Indexed']);
    expect(certificateTitle(detail())).toBe('ا ب ج 1234');
    expect(certificateTitle(detail({ plateDisplay: null }))).toBe('بدون لوحة مستخرجة');
    expect(pdfFileName('a/b:c')).toBe('a-b-c.pdf');
    expect(pdfFileName('شهادة.PDF')).toBe('شهادة.PDF');
  });

  it('works out batch progress', () => {
    expect(batchProgress({ batchNo: 1, createdAt: '', total: 10, extracted: 5, needsReview: 2, failed: 1, pending: 2, isReady: false })).toBe(0.8);
    expect(batchProgress({ batchNo: 1, createdAt: '', total: 0, extracted: 0, needsReview: 0, failed: 0, pending: 0, isReady: true })).toBe(1);
  });

  it('opens the Drive tools to the super admin only', () => {
    expect(canManageDrive('SuperAdmin')).toBe(true);
    expect(canManageDrive('Admin')).toBe(false);
    expect(canManageDrive('User')).toBe(false);
    expect(canManageDrive(undefined)).toBe(false);
  });

  it('checks a manual edit like the server and sends only what can change', () => {
    const form = editFormFrom(detail());
    expect(editProblem(form)).toBeNull();
    expect(editProblem({ ...form, plateLetters: 'ابجد' })).toBe('حروف اللوحة لازم تكون من 1 إلى 3 حروف عربية.');
    expect(editProblem({ ...form, plateLetters: 'ا ب' })).toBeNull();
    expect(editProblem({ ...form, plateDigits: '12a' })).toBe('أرقام اللوحة لازم تكون من 1 إلى 4 أرقام.');
    expect(editProblem({ ...form, plateLetters: '' })).toBe('لا يمكن مسح حروف اللوحة.');
    expect(editPayload({ ...form, plateLetters: 'س ص', make: ' ' })).toEqual({
      plateLetters: 'سص',
      plateDigits: '1234',
      make: '',
      model: 'كامري',
      color: 'أبيض',
      lessor: 'شركة',
    });
    const blank = editFormFrom(detail({ plateLetters: null, plateDigits: null }));
    expect(editProblem(blank)).toBeNull();
    expect(editPayload(blank)).not.toHaveProperty('plateLetters');
    expect(editPayload(blank)).not.toHaveProperty('plateDigits');
  });

  it('says what a batch sort sent', () => {
    expect(batchSortNote({ referralJobId: 'j', batchNo: 4, platesSent: 10, duplicatePlates: 2, skippedWithoutPlate: 1, skippedFailed: 1 })).toBe(
      'أُرسلت 10 لوحة من الدفعة 4 (2 مكررة)، وتُركت 2 شهادة بلا لوحة صالحة.',
    );
  });
});
