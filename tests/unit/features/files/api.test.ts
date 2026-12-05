import { api } from '@/api';
import {
  appendToDataFile,
  dataFileImportStatus,
  deleteCheckFile,
  downloadDataFile,
  listDataFiles,
  reorderDataFiles,
  replaceBankPlates,
  toggleCheckFile,
  uploadCheckFile,
  uploadDataFile,
} from '@/features/files/api';

import { fail, mockFetch, ok, requestOf, transfers, uploadReply } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';

beforeEach(() => signedInAs('User'));

describe('data files', () => {
  it('lists with the header', async () => {
    const fetchMock = mockFetch().mockResolvedValue(
      ok({ header: { totalFilesCount: 0, groupTotalRows: 0, currentUserRows: 0, groupName: 'فريق', maxRows: null, remainingRows: null }, items: [] }),
    );
    await expect(listDataFiles(api())).resolves.toMatchObject({ header: { groupName: 'فريق' }, items: [] });
    expect(requestOf(fetchMock)).toMatchObject({ method: 'GET', path: '/data-files' });
  });

  it('uploads the file with the password, and returns the new id', async () => {
    transfers().upload.mockResolvedValue(uploadReply(201, 'new-id'));
    await expect(uploadDataFile(api(), { fileUri: 'file:///cache/a.xlsx', password: ' 1234 ' })).resolves.toBe('new-id');
    expect(transfers().upload.mock.calls[0]![0]).toMatchObject({
      url: 'https://api.test/api/data-files',
      fileUri: 'file:///cache/a.xlsx',
      fieldName: 'File',
      fields: { Password: '1234' },
      method: 'POST',
    });
  });

  it('leaves the password out when empty', async () => {
    transfers().upload.mockResolvedValue(uploadReply(201, 'new-id'));
    await uploadDataFile(api(), { fileUri: 'file:///cache/a.xlsx', password: '' });
    expect(transfers().upload.mock.calls[0]![0].fields).toEqual({});
  });

  it('reports a duplicate name as a 409', async () => {
    transfers().upload.mockResolvedValue(uploadReply(409, null, 'الملف ده موجود بالفعل.'));
    await expect(uploadDataFile(api(), { fileUri: 'file:///cache/a.xlsx' })).rejects.toMatchObject({ status: 409 });
  });

  it('appends, reads the import status, reorders and downloads', async () => {
    transfers().upload.mockResolvedValue(uploadReply(200, true));
    await appendToDataFile(api(), 'f1', { fileUri: 'file:///cache/b.xlsx' });
    expect(transfers().upload.mock.calls[0]![0].url).toBe('https://api.test/api/data-files/f1/append');

    const fetchMock = mockFetch()
      .mockResolvedValueOnce(ok({ id: 'f1', status: 'Completed', rowCount: 340, importError: null }))
      .mockResolvedValueOnce(ok(true));
    await expect(dataFileImportStatus(api(), 'f1')).resolves.toMatchObject({ status: 'Completed', rowCount: 340 });
    await reorderDataFiles(api(), [{ id: 'f1', sortOrder: 1 }]);
    expect(requestOf(fetchMock, 1)).toMatchObject({ method: 'PATCH', path: '/data-files/reorder', body: { items: [{ id: 'f1', sortOrder: 1 }] } });

    transfers().download.mockResolvedValue('file:///cache/dl/a.xlsx');
    await expect(downloadDataFile(api(), 'f1', 'file:///cache/dl/')).resolves.toBe('file:///cache/dl/a.xlsx');
    expect(transfers().download.mock.calls[0]![0]).toMatchObject({
      url: 'https://api.test/api/data-files/f1/download',
      destination: 'file:///cache/dl/',
    });
  });
});

describe('check files', () => {
  it('uploads, toggles and deletes', async () => {
    transfers().upload.mockResolvedValue(
      uploadReply(201, { id: 'c1', fileName: 'a.xlsx', totalPlates: 50, isActive: true, uploaderName: 'أنت', createdAt: '2026-12-05T10:00:00' }),
    );
    await expect(uploadCheckFile(api(), { fileUri: 'file:///cache/a.xlsx' })).resolves.toMatchObject({ totalPlates: 50 });

    const fetchMock = mockFetch().mockResolvedValueOnce(ok(true)).mockResolvedValueOnce(ok(true));
    await toggleCheckFile(api(), 'c1');
    await deleteCheckFile(api(), 'c1');
    expect(requestOf(fetchMock, 0)).toMatchObject({ method: 'PATCH', path: '/check-files/c1/toggle-active' });
    expect(requestOf(fetchMock, 1)).toMatchObject({ method: 'DELETE', path: '/check-files/c1' });
  });

  it('replaces one bank with the bank name', async () => {
    transfers().upload.mockResolvedValue(
      uploadReply(200, {
        bankName: 'الراجحي',
        deletedCount: 10,
        insertedCount: 12,
        skippedDuplicateCount: 1,
        plateColumn: 'اللوحة',
        vehicleTypeColumn: null,
        chassisColumn: null,
      }),
    );
    await expect(replaceBankPlates(api(), { fileUri: 'file:///cache/a.xlsx', bankName: ' الراجحي ' })).resolves.toMatchObject({
      insertedCount: 12,
    });
    expect(transfers().upload.mock.calls[0]![0]).toMatchObject({
      url: 'https://api.test/api/check-files/replace-bank-plates',
      fields: { BankName: 'الراجحي' },
    });
  });

  it('passes the server refusal', async () => {
    mockFetch().mockResolvedValue(fail(403, 'ليس لديك صلاحية'));
    await expect(toggleCheckFile(api(), 'c1')).rejects.toMatchObject({ status: 403 });
  });
});
