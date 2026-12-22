// Fake server replies for tests: global fetch is swapped for a jest mock, so nothing reaches a real
// server. Paths are the part after /api, without the query.

/** Replaces global fetch with a mock. Returns it so tests can queue replies and read the calls. */
export function mockFetch() {
  const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

/** A JSON reply. */
export const jsonResponse = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** The backend's success envelope around `data`. */
export const ok = (data: unknown, message = 'Success') =>
  jsonResponse(200, { success: true, message, data, errors: null, traceId: 't', statusCode: 200 });

/** The backend's failure envelope. */
export const fail = (status: number, message: string, errors: string[] = [message]) =>
  jsonResponse(status, { success: false, message, data: null, errors, traceId: 't', statusCode: status });

/** A request's body: parsed JSON, or a sent form as an object. */
function readBody(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== 'string') return undefined;
  const isForm = new Headers(init.headers).get('Content-Type')?.includes('x-www-form-urlencoded');
  return isForm ? Object.fromEntries(new URLSearchParams(init.body)) : JSON.parse(init.body);
}

/** A fetch mock that answers by `METHOD /path`; unknown routes answer 404. */
export function routeFetch(routes: Record<string, (request: { query: URLSearchParams; body: unknown; headers: Headers }) => Response>) {
  return mockFetch().mockImplementation(async (url, init) => {
    const [path = '', qs] = url.replace(/^https?:\/\/[^/]+\/api(?=\/|\?|$)/, '').split('?');
    const handler = routes[`${init?.method ?? 'GET'} ${path}`];
    if (!handler) return fail(404, 'Resource Not Found');
    return handler({
      query: new URLSearchParams(qs),
      body: readBody(init),
      headers: new Headers(init?.headers),
    });
  });
}

/** A fetch that never answers, but stops when its request is aborted (timeouts, cancel). */
export function hangingFetch() {
  return mockFetch().mockImplementation(
    (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        const abort = () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        if (init?.signal?.aborted) abort();
        else init?.signal?.addEventListener('abort', abort);
      }),
  );
}

/** The request a fetch mock received: method, path after /api, query, headers and parsed JSON body. */
export function requestOf(fetchMock: jest.Mock, call = 0) {
  const [url, init] = fetchMock.mock.calls[call] as [string, RequestInit];
  const [path, qs] = url.replace(/^https?:\/\/[^/]+\/api(?=\/|\?|$)/, '').split('?');
  return {
    method: init.method,
    path,
    query: new URLSearchParams(qs),
    headers: new Headers(init.headers),
    body: readBody(init),
  };
}

type FakeTransfers = {
  upload: jest.Mock<Promise<{ status: number; body: string }>, [Record<string, unknown>]>;
  download: jest.Mock<Promise<string>, [Record<string, unknown>]>;
  writeFile: jest.Mock<Promise<void>, [string, Uint8Array]>;
};

/** The app's native transfer layer (mocked in tests/setup.ts), to program uploads and downloads. */
export function transfers(): FakeTransfers {
  return jest.requireMock<{ nativeTransfers: FakeTransfers }>('@/api/transfers').nativeTransfers;
}

/** An upload reply in the backend's envelope. */
export const uploadReply = (status: number, data: unknown, message = 'Success') => ({
  status,
  body: JSON.stringify({ success: status < 400, message, data, errors: status < 400 ? null : [message], statusCode: status }),
});
