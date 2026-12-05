import { waitFor } from '@testing-library/react-native';

import { createApiClient, type ApiClientOptions, type Transfers } from '@/api/client';
import { MESSAGES } from '@/api/errors';

import { fail, hangingFetch, jsonResponse, mockFetch, ok, requestOf } from '../../utils/api';

const BASE = 'https://api.test/api';

function makeClient(options: Partial<ApiClientOptions> = {}) {
  return createApiClient({ baseUrl: BASE, getAccessToken: () => 'token-1', ...options });
}

describe('requests', () => {
  it('unwraps the envelope and sends the token', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok({ id: 7 }));
    await expect(makeClient().get('/me')).resolves.toEqual({ id: 7 });
    const request = requestOf(fetchMock);
    expect(request).toMatchObject({ method: 'GET', path: '/me' });
    expect(request.headers.get('authorization')).toBe('Bearer token-1');
    expect(request.headers.get('accept')).toBe('application/json');
  });

  it('builds the query string, skipping empty values and repeating arrays', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok([]));
    await makeClient().get('/files', { query: { page: 2, search: 'أ ب', status: null, ids: [1, 2], none: undefined } });
    const { query } = requestOf(fetchMock);
    expect(query.get('page')).toBe('2');
    expect(query.get('search')).toBe('أ ب');
    expect(query.getAll('ids')).toEqual(['1', '2']);
    expect(query.has('status')).toBe(false);
    expect(query.has('none')).toBe(false);
  });

  it('sends a JSON body', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok(true));
    await makeClient().post('/things', { name: 'x' });
    const request = requestOf(fetchMock);
    expect(request.headers.get('content-type')).toContain('application/json');
    expect(request.body).toEqual({ name: 'x' });
  });

  it('leaves the token off when asked', async () => {
    const fetchMock = mockFetch().mockResolvedValue(ok({}));
    await makeClient().post('/auth/login', {}, { auth: false });
    expect(requestOf(fetchMock).headers.get('authorization')).toBeNull();
  });

  it('returns plain JSON as it is and null for no content', async () => {
    mockFetch()
      .mockResolvedValueOnce(jsonResponse(200, [1, 2]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(makeClient().get('/plain')).resolves.toEqual([1, 2]);
    await expect(makeClient().delete('/plain')).resolves.toBeNull();
  });
});

describe('errors', () => {
  it('turns an error envelope into an Arabic ApiError', async () => {
    mockFetch().mockResolvedValue(fail(404, 'Resource Not Found', ['x']));
    await expect(makeClient().get('/x')).rejects.toMatchObject({ kind: 'http', status: 404, message: MESSAGES.notFound });
  });

  it('treats a 200 with success: false as a failure', async () => {
    mockFetch().mockResolvedValue(jsonResponse(200, { success: false, message: 'اسم الملف مكرر', statusCode: 409 }));
    await expect(makeClient().get('/x')).rejects.toMatchObject({ status: 409, message: 'اسم الملف مكرر' });
  });

  it('reports a dropped connection as no internet', async () => {
    mockFetch().mockRejectedValue(new TypeError('Network request failed'));
    await expect(makeClient().get('/x')).rejects.toMatchObject({ kind: 'network', message: MESSAGES.offline });
  });

  it('gives up after the timeout', async () => {
    hangingFetch();
    await expect(makeClient({ timeoutMs: 30 }).get('/slow')).rejects.toMatchObject({
      kind: 'timeout',
      message: MESSAGES.timeout,
    });
  });

  it('stops when the caller cancels', async () => {
    hangingFetch();
    const controller = new AbortController();
    const pending = makeClient().get('/slow', { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
  });
});

describe('expired session', () => {
  /** /me answers only the fresh token. */
  function meEndpoint() {
    return mockFetch().mockImplementation(async (_url, init) =>
      new Headers(init.headers).get('authorization') === 'Bearer fresh' ? ok({ id: 1 }) : fail(401, 'Unauthorized'),
    );
  }

  it('refreshes once and repeats the request with the new token', async () => {
    meEndpoint();
    let token = 'old';
    const refresh = jest.fn(async () => {
      token = 'fresh';
      return true;
    });
    const client = makeClient({ getAccessToken: () => token, refreshSession: refresh });
    await expect(client.get('/me')).resolves.toEqual({ id: 1 });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shares one refresh between requests that fail together', async () => {
    meEndpoint();
    let token = 'old';
    const refresh = jest.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      token = 'fresh';
      return true;
    });
    const client = makeClient({ getAccessToken: () => token, refreshSession: refresh });
    await expect(Promise.all([client.get('/me'), client.get('/me'), client.get('/me')])).resolves.toHaveLength(3);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('signs out when the refresh fails', async () => {
    meEndpoint();
    const onUnauthorized = jest.fn();
    const client = makeClient({ getAccessToken: () => 'old', refreshSession: async () => false, onUnauthorized });
    await expect(client.get('/me')).rejects.toMatchObject({ status: 401, message: MESSAGES.sessionExpired });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the refresh itself cannot reach the server', async () => {
    meEndpoint();
    const onUnauthorized = jest.fn();
    const refreshSession = async () => {
      throw new TypeError('Network request failed');
    };
    const client = makeClient({ getAccessToken: () => 'old', refreshSession, onUnauthorized });
    await expect(client.get('/me')).rejects.toMatchObject({ kind: 'network', message: MESSAGES.offline });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('lets the caller cancel while waiting for a refresh, without stopping the refresh', async () => {
    meEndpoint();
    let finishRefresh: (ok: boolean) => void = () => undefined;
    const refreshSession = jest.fn(() => new Promise<boolean>((resolve) => (finishRefresh = resolve)));
    const client = makeClient({ getAccessToken: () => 'old', refreshSession });
    const controller = new AbortController();
    const waiting = client.get('/me', { signal: controller.signal });
    await waitFor(() => expect(refreshSession).toHaveBeenCalled());
    controller.abort();
    await expect(waiting).rejects.toMatchObject({ kind: 'cancelled' });
    finishRefresh(true);
  });

  it('never refreshes for a request sent without the token', async () => {
    mockFetch().mockResolvedValue(fail(401, 'Unauthorized'));
    const refresh = jest.fn(async () => true);
    await expect(makeClient({ refreshSession: refresh }).post('/auth/login', {}, { auth: false })).rejects.toMatchObject({
      status: 401,
    });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('file transfers', () => {
  function fakeTransfers(result: { status: number; body: string }) {
    return {
      upload: jest.fn<ReturnType<Transfers['upload']>, Parameters<Transfers['upload']>>(async () => result),
      download: jest.fn<ReturnType<Transfers['download']>, Parameters<Transfers['download']>>(
        async () => 'file:///saved.xlsx',
      ),
      writeFile: jest.fn<ReturnType<Transfers['writeFile']>, Parameters<Transfers['writeFile']>>(async () => undefined),
    };
  }

  it('uploads with the token, the extra fields and progress, and unwraps the reply', async () => {
    const transfers = fakeTransfers({ status: 200, body: JSON.stringify({ success: true, data: { id: 3 } }) });
    const onProgress = jest.fn();
    const data = await makeClient({ transfers }).upload('/check-files', {
      fileUri: 'file:///a.xlsx',
      mimeType: 'application/vnd.ms-excel',
      fields: { name: 'ملف', password: undefined },
      onProgress,
    });
    expect(data).toEqual({ id: 3 });
    const args = transfers.upload.mock.calls[0]![0];
    expect(args.url).toBe(`${BASE}/check-files`);
    expect(args.fileUri).toBe('file:///a.xlsx');
    expect(args.fieldName).toBe('file');
    expect(args.headers.Authorization).toBe('Bearer token-1');
    expect(args.fields).toEqual({ name: 'ملف' });
    args.onProgress?.({ bytesSent: 50, totalBytes: 200 });
    expect(onProgress).toHaveBeenCalledWith({ loaded: 50, total: 200, fraction: 0.25 });
  });

  it('refreshes and retries a download refused with 401 (status read from the native error)', async () => {
    const transfers = fakeTransfers({ status: 200, body: '' });
    transfers.download
      .mockRejectedValueOnce(new Error('Unable to download a file: HTTP 401'))
      .mockResolvedValueOnce('file:///saved.xlsx');
    let token = 'old';
    const refreshSession = jest.fn(async () => {
      token = 'fresh';
      return true;
    });
    const client = makeClient({ transfers, getAccessToken: () => token, refreshSession });
    await expect(client.download('/data-files/1/download', { destination: 'file:///d/a.xlsx' })).resolves.toBe('file:///saved.xlsx');
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(transfers.download.mock.calls[1]![0].headers.Authorization).toBe('Bearer fresh');
  });

  it('downloads a POST-built file by writing the reply bytes', async () => {
    const transfers = fakeTransfers({ status: 200, body: '' });
    const fetchMock = mockFetch().mockResolvedValue(new Response(new Uint8Array([7, 8, 9]), { status: 200 }));
    await expect(
      makeClient({ transfers }).downloadPost('/check-sessions/multi-export', { sessionIds: ['a'] }, { destination: 'file:///d/x.xlsx' }),
    ).resolves.toBe('file:///d/x.xlsx');
    expect(requestOf(fetchMock)).toMatchObject({ method: 'POST', body: { sessionIds: ['a'] } });
    expect(transfers.writeFile).toHaveBeenCalledWith('file:///d/x.xlsx', new Uint8Array([7, 8, 9]));
  });

  it('turns a refused POST download into an ApiError without writing', async () => {
    const transfers = fakeTransfers({ status: 200, body: '' });
    mockFetch().mockResolvedValue(fail(400, 'يجب تحديد جلسة واحدة على الأقل للتصدير.'));
    await expect(
      makeClient({ transfers }).downloadPost('/check-sessions/multi-export', { sessionIds: [] }, { destination: 'file:///d/x.xlsx' }),
    ).rejects.toMatchObject({ status: 400, message: 'يجب تحديد جلسة واحدة على الأقل للتصدير.' });
    expect(transfers.writeFile).not.toHaveBeenCalled();
  });

  it('turns an upload error reply into an ApiError', async () => {
    const transfers = fakeTransfers({ status: 409, body: JSON.stringify({ success: false, message: 'يوجد ملف بنفس الاسم' }) });
    await expect(makeClient({ transfers }).upload('/x', { fileUri: 'file:///a' })).rejects.toMatchObject({
      status: 409,
      message: 'يوجد ملف بنفس الاسم',
    });
  });

  it('says a timed-out upload took too long', async () => {
    const transfers = fakeTransfers({ status: 200, body: '' });
    transfers.upload.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
    await expect(makeClient({ transfers }).upload('/x', { fileUri: 'file:///a' })).rejects.toMatchObject({
      kind: 'timeout',
      message: MESSAGES.uploadTimeout,
    });
  });

  it('downloads to the given place with the token', async () => {
    const transfers = fakeTransfers({ status: 200, body: '' });
    const path = await makeClient({ transfers }).download('/check-files/3/download', { destination: 'file:///cache/' });
    expect(path).toBe('file:///saved.xlsx');
    const args = transfers.download.mock.calls[0]![0];
    expect(args.url).toBe(`${BASE}/check-files/3/download`);
    expect(args.headers.Authorization).toBe('Bearer token-1');
    expect(args.destination).toBe('file:///cache/');
  });
});
