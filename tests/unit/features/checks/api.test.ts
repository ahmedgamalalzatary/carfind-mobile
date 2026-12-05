import { api } from '@/api';
import {
  allPlates,
  convertToDataFile,
  deleteAllSessions,
  exportSessions,
  manualCheck,
  sessionPlates,
  updateRow,
} from '@/features/checks/api';

import { fail, mockFetch, ok, requestOf, transfers } from '../../../utils/api';
import { signedInAs } from '../../../utils/auth';

beforeEach(() => signedInAs('User'));

describe('check sessions API', () => {
  it('sends a manual check with the location, leaving blanks out', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok({ sessionId: 's1', displayName: 'تشييك', plate: { id: 1 } }));
    await manualCheck(api(), { plateNumber: 'ابج1234', vehicleType: ' ', district: 'الملز', latitude: 24.7, longitude: 46.7 });
    expect(requestOf(fetchMock)).toMatchObject({
      method: 'POST',
      path: '/check-sessions/manual-check',
      body: { plateNumber: 'ابج1234', district: 'الملز', latitude: 24.7, longitude: 46.7 },
    });
    expect(requestOf(fetchMock).body).not.toHaveProperty('vehicleType');
  });

  it('pages session plates and all plates', async () => {
    const page = { items: [], pageNumber: 2, pageSize: 50, totalCount: 70, totalPages: 2 };
    const fetchMock = mockFetch().mockImplementation(async () => ok(page));
    await sessionPlates(api(), 's1', 2, 50);
    await allPlates(api(), 1, 50);
    expect(requestOf(fetchMock, 0)).toMatchObject({ path: '/check-sessions/s1/plates' });
    expect(requestOf(fetchMock, 0).query.get('page')).toBe('2');
    expect(requestOf(fetchMock, 1)).toMatchObject({ path: '/check-sessions/plates' });
  });

  it('edits a row with the whole-session switch', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(true));
    await updateRow(api(), 9, { rawPlate: 'ابج1234', district: 'الملز', street: 'التحلية', applyDistrictStreetToWholeSession: true });
    expect(requestOf(fetchMock)).toMatchObject({
      method: 'PUT',
      path: '/check-sessions/plates/9',
      body: { rawPlate: 'ابج1234', district: 'الملز', street: 'التحلية', applyDistrictStreetToWholeSession: true },
    });
  });

  it('passes the server refusal while a session records', async () => {
    mockFetch().mockResolvedValue(fail(409, 'الجلسة لسه شغالة — أوقفها الأول قبل التعديل.'));
    await expect(updateRow(api(), 9, { rawPlate: 'ابج1234', applyDistrictStreetToWholeSession: false })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('deletes all and returns the count', async () => {
    mockFetch().mockResolvedValue(ok(4, 'اتمسح 4 جلسة تشييك.'));
    await expect(deleteAllSessions(api())).resolves.toBe(4);
  });

  it('exports several sessions with one POST', async () => {
    const fetchMock = mockFetch().mockResolvedValue(new Response(new Uint8Array([1]), { status: 200 }));
    await exportSessions(api(), ['s1', 's2'], 'file:///d/a.xlsx');
    expect(requestOf(fetchMock)).toMatchObject({ method: 'POST', path: '/check-sessions/multi-export', body: { sessionIds: ['s1', 's2'] } });
    expect(transfers().writeFile).toHaveBeenCalledWith('file:///d/a.xlsx', new Uint8Array([1]));
  });

  it('converts to a new or an existing data file', async () => {
    const fetchMock = mockFetch().mockImplementation(async () => ok({ dataFileId: 'f1', appendedCount: 12 }));
    await expect(convertToDataFile(api(), { newDataFileName: 'لوحات تشييك' })).resolves.toEqual({ dataFileId: 'f1', appendedCount: 12 });
    await convertToDataFile(api(), { existingDataFileId: 'f1' });
    expect(requestOf(fetchMock, 0).body).toEqual({ newDataFileName: 'لوحات تشييك' });
    expect(requestOf(fetchMock, 1).body).toEqual({ existingDataFileId: 'f1' });
  });
});
