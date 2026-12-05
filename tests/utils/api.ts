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

/** A fetch mock that answers by `METHOD /path`; unknown routes answer 404. */
export function routeFetch(routes: Record<string, (request: { query: URLSearchParams; body: unknown; headers: Headers }) => Response>) {
  return mockFetch().mockImplementation(async (url, init) => {
    const [path = '', qs] = url.replace(/^.*\/api/, '').split('?');
    const handler = routes[`${init?.method ?? 'GET'} ${path}`];
    if (!handler) return fail(404, 'Resource Not Found');
    return handler({
      query: new URLSearchParams(qs),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: new Headers(init?.headers),
    });
  });
}

/** A fetch that never answers, but stops when its request is aborted (timeouts, cancel). */
export function hangingFetch() {
  return mockFetch().mockImplementation(
    (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
      }),
  );
}

/** The request a fetch mock received: method, path after /api, query, headers and parsed JSON body. */
export function requestOf(fetchMock: jest.Mock, call = 0) {
  const [url, init] = fetchMock.mock.calls[call] as [string, RequestInit];
  const [path, qs] = url.replace(/^.*\/api/, '').split('?');
  return {
    method: init.method,
    path,
    query: new URLSearchParams(qs),
    headers: new Headers(init.headers),
    body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
  };
}
