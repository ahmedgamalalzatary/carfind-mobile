import {
  activeCheckFile,
  checkFileProblem,
  bankInFileName,
  CHECK_FILE_RULES,
  dataFileAccess,
  DATA_FILE_RULES,
  dragShifts,
  dropIndex,
  filterCheckFiles,
  importOutcome,
  knownBank,
  isImporting,
  moveFileTo,
  quotaInfo,
  withName,
  type CheckFile,
  type DataFile,
} from '@/features/files/rules';

import { permissionsReply } from '../../../utils/auth';

const file = (overrides: Partial<DataFile> = {}): DataFile => ({
  id: 'f1',
  fileName: 'حي الملز.xlsx',
  rowCount: 1200,
  isActiveForFiltering: true,
  sortOrder: 1,
  requiresPassword: false,
  ownerName: 'أحمد علي',
  importStatus: 'Completed',
  createdAt: '2026-12-01T10:00:00',
  ...overrides,
});

const me = (role: 'User' | 'Admin' | 'SuperAdmin' = 'User') => ({ role, fullName: 'أحمد علي' });

describe('dataFileAccess', () => {
  it('lets a user with upload permission manage only their own files', () => {
    const perms = permissionsReply({ canUploadDataFiles: true }) as never;
    expect(dataFileAccess(file(), me(), perms)).toMatchObject({ mine: true, canManage: true, readOnly: false });
    expect(dataFileAccess(file({ ownerName: 'سارة' }), me(), perms)).toMatchObject({ mine: false, canManage: false, readOnly: true });
  });

  it('keeps even own files read-only without upload permission (as the backend)', () => {
    const perms = permissionsReply({ canUploadDataFiles: false }) as never;
    expect(dataFileAccess(file(), me(), perms)).toMatchObject({ canManage: false, readOnly: true });
  });

  it('lets the admin and super admin manage every file in scope', () => {
    expect(dataFileAccess(file({ ownerName: 'سارة' }), me('Admin'), permissionsReply() as never).canManage).toBe(true);
    expect(dataFileAccess(file({ ownerName: 'سارة' }), me('SuperAdmin'), permissionsReply() as never).canManage).toBe(true);
  });

  it('flags files the admin did not allow this user to sort against', () => {
    const perms = permissionsReply({ sortableDataFileIds: ['f2'] }) as never;
    expect(dataFileAccess(file({ id: 'f1' }), me(), perms).sortBlocked).toBe(true);
    expect(dataFileAccess(file({ id: 'f2' }), me(), perms).sortBlocked).toBe(false);
    expect(dataFileAccess(file(), me(), permissionsReply({ sortableDataFileIds: [] }) as never).sortBlocked).toBe(false);
    expect(dataFileAccess(file(), me('Admin'), permissionsReply({ sortableDataFileIds: ['f2'] }) as never).sortBlocked).toBe(false);
  });
});

describe('quotaInfo', () => {
  it('shows usage against the limit', () => {
    expect(quotaInfo({ groupTotalRows: 2500, maxRows: 10000, remainingRows: 7500 })).toEqual({
      text: 'استهلاك السعة: 2,500 / 10,000 صف',
      level: 'ok',
      fraction: 0.25,
    });
  });

  it('warns with 10% or less left, and blocks when full', () => {
    expect(quotaInfo({ groupTotalRows: 9200, maxRows: 10000, remainingRows: 800 }).level).toBe('low');
    expect(quotaInfo({ groupTotalRows: 10000, maxRows: 10000, remainingRows: 0 }).level).toBe('full');
  });

  it('says unlimited without a limit', () => {
    expect(quotaInfo({ groupTotalRows: 2500, maxRows: null, remainingRows: null })).toEqual({
      text: 'استهلاك السعة: 2,500 صف (غير محدود)',
      level: 'unlimited',
      fraction: 0,
    });
  });
});

describe('isImporting', () => {
  it('is true while pending or processing', () => {
    expect(isImporting('Pending')).toBe(true);
    expect(isImporting('Processing')).toBe(true);
    expect(isImporting('Completed')).toBe(false);
    expect(isImporting('Failed')).toBe(false);
  });
});

describe('moveFileTo', () => {
  const list = [file({ id: 'a', sortOrder: 1 }), file({ id: 'b', sortOrder: 2 }), file({ id: 'c', sortOrder: 3 })];

  it('puts the file at its new place and numbers the order from 1', () => {
    expect(moveFileTo(list, 'c', 1)).toEqual([
      { id: 'a', sortOrder: 1 },
      { id: 'c', sortOrder: 2 },
      { id: 'b', sortOrder: 3 },
    ]);
    expect(moveFileTo(list, 'a', 2)?.map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });

  it('keeps the places the files already hold, so nobody jumps over a colleague', () => {
    const mine = [file({ id: 'a', sortOrder: 4 }), file({ id: 'b', sortOrder: 6 }), file({ id: 'c', sortOrder: 9 })];
    expect(moveFileTo(mine, 'c', 0)).toEqual([
      { id: 'c', sortOrder: 4 },
      { id: 'a', sortOrder: 6 },
      { id: 'b', sortOrder: 9 },
    ]);
  });

  it('gives files that share a place different ones', () => {
    const tied = [file({ id: 'a', sortOrder: 2 }), file({ id: 'b', sortOrder: 2 })];
    expect(moveFileTo(tied, 'b', 0)).toEqual([
      { id: 'b', sortOrder: 2 },
      { id: 'a', sortOrder: 3 },
    ]);
  });

  it('does nothing past the ends, in the same place, or for an unknown file', () => {
    expect(moveFileTo(list, 'a', -1)).toBeNull();
    expect(moveFileTo(list, 'c', 3)).toBeNull();
    expect(moveFileTo(list, 'b', 1)).toBeNull();
    expect(moveFileTo(list, 'x', 1)).toBeNull();
  });
});

describe('dropIndex', () => {
  const heights = [
    { top: 0, height: 100 },
    { top: 110, height: 200 },
    { top: 320, height: 100 },
  ];

  it('moves past a neighbour once half of it is crossed', () => {
    expect(dropIndex(heights, 0, 90)).toBe(0);
    expect(dropIndex(heights, 0, 120)).toBe(1);
    expect(dropIndex(heights, 0, 300)).toBe(2);
    expect(dropIndex(heights, 2, -120)).toBe(1);
    expect(dropIndex(heights, 2, -300)).toBe(0);
  });

  it('stays within the list', () => {
    expect(dropIndex(heights, 1, 9999)).toBe(2);
    expect(dropIndex(heights, 1, -9999)).toBe(0);
  });
});

describe('bank names', () => {
  const banks = [
    { name: 'الراجحي', plateCount: 900 },
    { name: 'البنك الأهلي', plateCount: 40 },
    { name: 'الأهلي', plateCount: 5 },
  ];

  it('finds the bank meant by a name typed another way', () => {
    expect(knownBank('الراجحي', banks)?.name).toBe('الراجحي');
    expect(knownBank('  البنك  الاهلى ', banks)?.name).toBe('البنك الأهلي');
    expect(knownBank('الرياض', banks)).toBeNull();
    expect(knownBank('', banks)).toBeNull();
  });

  it("reads the bank from the file's name, the longest name first", () => {
    expect(bankInFileName('محفظة_البنك_الاهلي_ديسمبر.xlsx', banks)?.name).toBe('البنك الأهلي');
    expect(bankInFileName('r.xlsx', banks)).toBeNull();
  });
});

describe('checkFileProblem', () => {
  it('accepts Excel and CSV within the size', () => {
    expect(checkFileProblem({ name: 'a.xlsx', size: 1000 }, DATA_FILE_RULES)).toBeNull();
    expect(checkFileProblem({ name: 'A.CSV', size: 1000 }, CHECK_FILE_RULES)).toBeNull();
  });

  it('refuses other types, empty and too big files', () => {
    expect(checkFileProblem({ name: 'a.pdf', size: 10 }, DATA_FILE_RULES)).toBe('اختر ملف Excel أو CSV.');
    expect(checkFileProblem({ name: 'a.xlsx', size: 0 }, DATA_FILE_RULES)).toBe('الملف فارغ.');
    expect(checkFileProblem({ name: 'a.xlsx', size: 51 * 1024 * 1024 }, CHECK_FILE_RULES)).toBe('حجم الملف أكبر من 47 م.ب.');
    expect(checkFileProblem({ name: 'a.xlsx', size: 201 * 1024 * 1024 }, DATA_FILE_RULES)).toBe('حجم الملف أكبر من 190 م.ب.');
  });

  it('refuses what the server would cut off: its limits are for the whole request, in decimal megabytes', () => {
    expect(checkFileProblem({ name: 'a.xlsx', size: 50_000_000 }, CHECK_FILE_RULES)).not.toBeNull();
    expect(checkFileProblem({ name: 'a.xlsx', size: 200_000_000 }, DATA_FILE_RULES)).not.toBeNull();
  });
});

describe('withName', () => {
  it('keeps the original extension', () => {
    expect(withName('حي الملز.xlsx', 'حي الملز 2')).toBe('حي الملز 2.xlsx');
    expect(withName('a.xlsx', 'b.xlsx')).toBe('b.xlsx');
    expect(withName('a.csv', '  ')).toBe('a.csv');
    expect(withName('a.xlsx', 'b/c')).toBe('b c.xlsx');
  });
});

describe('check files', () => {
  const files: CheckFile[] = [
    { id: '1', fileName: 'بنك الراجحي.xlsx', totalPlates: 900, isActive: false, uploaderName: 'سارة', createdAt: '2026-12-01T10:00:00' },
    { id: '2', fileName: 'المجمع ديسمبر.xlsx', totalPlates: 5000, isActive: true, uploaderName: 'أحمد', createdAt: '2026-12-03T10:00:00' },
  ];

  it('filters by name and state', () => {
    expect(filterCheckFiles(files, 'راجحي', 'all').map((f) => f.id)).toEqual(['1']);
    expect(filterCheckFiles(files, '', 'active').map((f) => f.id)).toEqual(['2']);
    expect(filterCheckFiles(files, '', 'disabled').map((f) => f.id)).toEqual(['1']);
    expect(filterCheckFiles(files, '', 'all')).toHaveLength(2);
  });

  it('finds the active reference', () => {
    expect(activeCheckFile(files)?.id).toBe('2');
    expect(activeCheckFile([files[0]!])).toBeNull();
  });
});

describe('importOutcome', () => {
  const upload = { id: 'f1', kind: 'upload' as const, name: 'a.xlsx' };
  const append = { id: 'f1', kind: 'append' as const, name: 'a.xlsx', before: { rowCount: 100, importError: null } };

  it('waits for an upload to complete or fail', () => {
    expect(importOutcome(upload, { status: 'Processing', rowCount: 0, importError: null })).toEqual({ done: false });
    expect(importOutcome(upload, { status: 'Completed', rowCount: 340, importError: null })).toEqual({
      done: true,
      ok: true,
      rowCount: 340,
      added: 340,
    });
    expect(importOutcome(upload, { status: 'Failed', rowCount: 0, importError: 'ملف تالف' })).toEqual({
      done: true,
      ok: false,
      error: 'ملف تالف',
    });
  });

  it('sees an append finish by its row count, not its status', () => {
    expect(importOutcome(append, { status: 'Completed', rowCount: 100, importError: null })).toEqual({ done: false });
    expect(importOutcome(append, { status: 'Completed', rowCount: 160, importError: null })).toEqual({
      done: true,
      ok: true,
      rowCount: 160,
      added: 60,
    });
  });

  it('sees an append refused by a new import error', () => {
    expect(importOutcome(append, { status: 'Completed', rowCount: 100, importError: 'امتلأت السعة' })).toEqual({
      done: true,
      ok: false,
      error: 'امتلأت السعة',
    });
    const hadError = { ...append, before: { rowCount: 100, importError: 'قديم' } };
    expect(importOutcome(hadError, { status: 'Completed', rowCount: 100, importError: 'قديم' })).toEqual({ done: false });
  });
});

describe('dragShifts', () => {
  const cards = [
    { id: 'mine1', height: 100 },
    { id: 'theirs', height: 50 },
    { id: 'mine2', height: 80 },
  ];

  it('sends the passed card to the free place and leaves the fixed one between them', () => {
    // After: mine2 (0-80), theirs (90-140), mine1.
    expect(dragShifts(cards, ['mine1', 'mine2'], 10, 0, 1)).toEqual({ mine1: 150, theirs: -20, mine2: -170 });
  });

  it('moves nothing while the card is still over its own place', () => {
    expect(dragShifts(cards, ['mine1', 'mine2'], 10, 0, 0)).toEqual({ mine1: 0, theirs: 0, mine2: 0 });
  });
});
