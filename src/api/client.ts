// The one way the app talks to the backend's REST API.
//
// - Unwraps the backend's envelope ({ success, message, data, ... }) and returns `data`.
// - Every failure is thrown as an ApiError with an Arabic message (see errors.ts).
// - Timeouts and caller cancels (AbortSignal) on every request.
// - On a 401 it asks `refreshSession` for new tokens once and repeats the request; requests that
//   fail together share one refresh. If the server refuses the refresh, `onUnauthorized` signs the
//   user out; if the refresh got no answer (offline), the session is kept.
// - File uploads and downloads go through `transfers` (native, with progress), so big files never
//   pass through JavaScript memory.
import { ApiError, MESSAGES, errorFromResponse, toApiError } from './errors';

export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue | QueryValue[]>;

export type RequestOptions = {
  query?: Query;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Sends the body as form fields instead of JSON, for a [FromForm] route that needs no file. */
  form?: boolean;
  /** Send the access token (default true). Login and refresh send false. */
  auth?: boolean;
  headers?: Record<string, string>;
};

export type TransferProgress = { loaded: number; total: number; fraction: number };

export type UploadOptions = {
  fileUri: string;
  /** The form field the backend reads the file from (default `file`). */
  fieldName?: string;
  mimeType?: string;
  /** Extra form fields; empty values are left out. */
  fields?: Record<string, string | number | boolean | null | undefined>;
  method?: 'POST' | 'PUT' | 'PATCH';
  onProgress?: (progress: TransferProgress) => void;
  signal?: AbortSignal;
  query?: Query;
};

export type DownloadOptions = {
  /** A file or folder URI; a folder takes the name the server gives. */
  destination: string;
  onProgress?: (progress: TransferProgress) => void;
  signal?: AbortSignal;
  query?: Query;
};

/** The native file transfer layer (src/api/transfers.ts in the app, a fake in tests). */
export type Transfers = {
  upload(args: {
    url: string;
    fileUri: string;
    fieldName: string;
    mimeType?: string;
    headers: Record<string, string>;
    fields: Record<string, string>;
    method: 'POST' | 'PUT' | 'PATCH';
    onProgress?: (progress: { bytesSent: number; totalBytes: number }) => void;
    signal?: AbortSignal;
  }): Promise<{ status: number; body: string }>;
  download(args: {
    url: string;
    destination: string;
    headers: Record<string, string>;
    onProgress?: (progress: { bytesWritten: number; totalBytes: number }) => void;
    signal?: AbortSignal;
  }): Promise<string>;
  /** Writes bytes to a local file (replacing it). */
  writeFile(destination: string, bytes: Uint8Array): Promise<void>;
};

export type ApiClientOptions = {
  /** `<origin>/api` */
  baseUrl: string;
  getAccessToken: () => string | null | undefined;
  /**
   * Gets new tokens: resolves true when the request may be repeated, false when the session is over.
   * Throws when it got no answer (offline, timeout, 5xx); the session is then kept.
   */
  refreshSession?: () => Promise<boolean>;
  /** Called once a session is over for good (refresh failed or impossible). */
  onUnauthorized?: () => void;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  transfers?: Transfers;
};

const DEFAULT_TIMEOUT_MS = 30_000;

export function buildQuery(query: Query | undefined): string {
  if (!query) return '';
  const params: string[] = [];
  for (const [key, raw] of Object.entries(query)) {
    for (const value of Array.isArray(raw) ? raw : [raw]) {
      if (value === null || value === undefined || value === '') continue;
      params.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return params.length ? `?${params.join('&')}` : '';
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Returns the reply's data, or throws the reply's error. */
function unwrap<T>(status: number, body: unknown): T {
  if (status < 200 || status >= 300) throw errorFromResponse(status, body);
  if (isRecord(body) && typeof body.success === 'boolean') {
    if (!body.success) {
      const declared = typeof body.statusCode === 'number' && body.statusCode >= 400 ? body.statusCode : 400;
      throw errorFromResponse(declared, body);
    }
    return (body.data ?? null) as T;
  }
  return body as T;
}

const progressOf = (loaded: number, total: number): TransferProgress => ({
  loaded,
  total,
  fraction: total > 0 ? Math.min(1, loaded / total) : 0,
});

export function createApiClient(options: ApiClientOptions) {
  const { baseUrl, getAccessToken, refreshSession, onUnauthorized, transfers } = options;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const root = baseUrl.replace(/\/+$/, '');

  let refreshing: Promise<boolean> | null = null;

  /** One refresh at a time: everyone who hits a 401 meanwhile waits for the same one. */
  function sharedRefresh(): Promise<boolean> {
    if (!refreshSession) return Promise.resolve(false);
    refreshing ??= refreshSession().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  function authHeaders(auth: boolean): Record<string, string> {
    const token = auth ? getAccessToken() : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  /** Waits for the shared refresh, but gives up at once when this caller cancels. */
  function awaitRefresh(signal: AbortSignal | undefined): Promise<boolean> {
    const refresh = sharedRefresh();
    if (!signal) return refresh;
    const cancelled = () => new ApiError({ kind: 'cancelled', message: MESSAGES.cancelled });
    if (signal.aborted) return Promise.reject(cancelled());
    return new Promise<boolean>((resolve, reject) => {
      const onAbort = () => reject(cancelled());
      signal.addEventListener('abort', onAbort, { once: true });
      refresh.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
    });
  }

  /** Runs `send`, and on a 401 refreshes once and runs it again. */
  async function withSession<T>(auth: boolean, send: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    try {
      return await send();
    } catch (error) {
      if (!(auth && error instanceof ApiError && error.status === 401)) throw error;
      let refreshed: boolean;
      try {
        refreshed = await awaitRefresh(signal);
      } catch (refreshError) {
        // No answer about the session (offline, timeout, 5xx): keep it, and report why.
        throw toApiError(refreshError);
      }
      if (refreshed) {
        try {
          return await send();
        } catch (retryError) {
          if (retryError instanceof ApiError && retryError.status === 401) onUnauthorized?.();
          throw retryError;
        }
      }
      onUnauthorized?.();
      throw error;
    }
  }

  /** One request; `read` turns a successful response into the result. */
  async function fetchOnce<T>(
    method: string,
    path: string,
    body: unknown,
    opts: RequestOptions,
    read: (response: Response) => Promise<T> = async (response) => unwrap<T>(response.status, parseBody(await response.text())),
  ): Promise<T> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, opts.timeoutMs ?? timeoutMs);
    const onCallerAbort = () => controller.abort();
    if (opts.signal?.aborted) controller.abort();
    opts.signal?.addEventListener('abort', onCallerAbort);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...authHeaders(opts.auth !== false),
        ...opts.headers,
      };
      if (body !== undefined) headers['Content-Type'] = opts.form ? 'application/x-www-form-urlencoded' : 'application/json';

      const response = await doFetch(`${root}${path}${buildQuery(opts.query)}`, {
        method,
        headers,
        body: body === undefined ? undefined : opts.form ? buildQuery(body as Query).slice(1) : JSON.stringify(body),
        signal: controller.signal,
      });
      return await read(response);
    } catch (error) {
      if (timedOut) throw new ApiError({ kind: 'timeout', message: MESSAGES.timeout });
      if (opts.signal?.aborted) throw new ApiError({ kind: 'cancelled', message: MESSAGES.cancelled });
      throw toApiError(error);
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  function request<T = unknown>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
    return withSession(opts.auth !== false, () => fetchOnce<T>(method, path, body, opts), opts.signal);
  }

  function requireTransfers(): Transfers {
    if (!transfers) throw new Error('createApiClient: file transfers are not set up');
    return transfers;
  }

  async function upload<T = unknown>(path: string, opts: UploadOptions): Promise<T> {
    const native = requireTransfers();
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(opts.fields ?? {})) {
      if (value !== null && value !== undefined && value !== '') fields[key] = String(value);
    }
    const send = async () => {
      try {
        const result = await native.upload({
          url: `${root}${path}${buildQuery(opts.query)}`,
          fileUri: opts.fileUri,
          fieldName: opts.fieldName ?? 'file',
          mimeType: opts.mimeType,
          headers: { Accept: 'application/json', ...authHeaders(true) },
          fields,
          method: opts.method ?? 'POST',
          onProgress: opts.onProgress && ((p) => opts.onProgress?.(progressOf(p.bytesSent, p.totalBytes))),
          signal: opts.signal,
        });
        return unwrap<T>(result.status, parseBody(result.body));
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.kind === 'timeout') throw new ApiError({ kind: 'timeout', message: MESSAGES.uploadTimeout });
        throw apiError;
      }
    };
    return withSession(true, send, opts.signal);
  }

  async function download(path: string, opts: DownloadOptions): Promise<string> {
    const native = requireTransfers();
    return withSession(true, async () => {
      try {
        return await native.download({
          url: `${root}${path}${buildQuery(opts.query)}`,
          destination: opts.destination,
          headers: authHeaders(true),
          onProgress: opts.onProgress && ((p) => opts.onProgress?.(progressOf(p.bytesWritten, p.totalBytes))),
          signal: opts.signal,
        });
      } catch (error) {
        // A failed native download keeps its HTTP status (see toApiError), so a 401 refreshes too.
        throw toApiError(error);
      }
    }, opts.signal);
  }

  /**
   * A file the server builds from a POST body (e.g. a combined export): native downloads only GET,
   * so the reply is read here and written to `destination`. Returns the file's URI.
   */
  async function downloadPost(path: string, body: unknown, opts: DownloadOptions): Promise<string> {
    const native = requireTransfers();
    const read = async (response: Response) => {
      if (response.status < 200 || response.status >= 300) throw errorFromResponse(response.status, parseBody(await response.text()));
      await native.writeFile(opts.destination, new Uint8Array(await response.arrayBuffer()));
      return opts.destination;
    };
    return withSession(
      true,
      () => fetchOnce('POST', path, body, { signal: opts.signal, query: opts.query, timeoutMs: 120_000 }, read),
      opts.signal,
    );
  }

  return {
    request,
    get: <T = unknown>(path: string, opts?: RequestOptions) => request<T>('GET', path, undefined, opts),
    post: <T = unknown>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('POST', path, body, opts),
    put: <T = unknown>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PUT', path, body, opts),
    patch: <T = unknown>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PATCH', path, body, opts),
    delete: <T = unknown>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, undefined, opts),
    upload,
    download,
    downloadPost,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
