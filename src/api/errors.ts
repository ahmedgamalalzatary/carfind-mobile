// Every failure becomes an ApiError with a clear Arabic message (contract 15). Raw exceptions and
// English server titles never reach the screen.
//
// The backend wraps every reply in { success, message, data, errors, traceId, statusCode }. Many of its
// messages are already Arabic; those are shown as they are (except on 5xx, which may leak internals).

export const MESSAGES = {
  offline: 'لا يوجد اتصال بالإنترنت. تأكد من الشبكة وحاول مرة أخرى.',
  timeout: 'الخادم لم يرد في الوقت المحدد. حاول مرة أخرى.',
  uploadTimeout: 'رفع الملف استغرق وقتًا طويلًا. تأكد من سرعة الإنترنت وحاول مرة أخرى.',
  cancelled: 'تم الإلغاء.',
  badRequest: 'البيانات المدخلة غير صحيحة. راجعها وحاول مرة أخرى.',
  sessionExpired: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.',
  forbidden: 'ليست لديك صلاحية لهذا الإجراء.',
  notFound: 'العنصر غير موجود، ربما تم حذفه.',
  conflict: 'هذا العنصر موجود بالفعل.',
  tooLarge: 'الملف أكبر من الحجم المسموح.',
  tooManyRequests: 'طلبات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.',
  server: 'حدث خطأ مؤقت في الخادم. حاول بعد قليل.',
  unknown: 'حدث خطأ غير متوقع. حاول مرة أخرى.',
} as const;

/** English messages the backend sends that people may see, in Arabic. */
const KNOWN_ENGLISH: Record<string, string> = {
  'email or password is not correct': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'account disabled.': 'الحساب موقوف. تواصل مع المشرف.',
  'please fill the form': 'أكمل البيانات المطلوبة.',
};

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'cancelled' | 'unknown';

export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  /** The server's own message, for logs; the screen shows `message`. */
  readonly serverMessage: string | null;
  readonly fieldErrors: FieldErrors | null;
  /** The reply's `errors` list as sent (e.g. an exception's text on a 500), for telling cases apart. */
  readonly serverErrors: string[];
  readonly traceId: string | null;

  constructor(init: {
    kind: ApiErrorKind;
    message: string;
    status?: number | null;
    serverMessage?: string | null;
    fieldErrors?: FieldErrors | null;
    serverErrors?: string[];
    traceId?: string | null;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.serverMessage = init.serverMessage ?? null;
    this.fieldErrors = init.fieldErrors ?? null;
    this.serverErrors = init.serverErrors ?? [];
    this.traceId = init.traceId ?? null;
  }
}

export function isArabic(text: unknown): text is string {
  return typeof text === 'string' && /[؀-ۿ]/.test(text);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function fallbackFor(status: number): string {
  if (status === 400 || status === 422) return MESSAGES.badRequest;
  if (status === 401) return MESSAGES.sessionExpired;
  if (status === 403) return MESSAGES.forbidden;
  if (status === 404) return MESSAGES.notFound;
  if (status === 409) return MESSAGES.conflict;
  if (status === 413) return MESSAGES.tooLarge;
  if (status === 429) return MESSAGES.tooManyRequests;
  if (status >= 500) return MESSAGES.server;
  return MESSAGES.unknown;
}

/** ASP.NET's automatic validation reply: { title, errors: { Field: [messages] } }. */
function readFieldErrors(value: unknown): FieldErrors | null {
  if (!isRecord(value) || !isRecord(value.errors)) return null;
  const result: FieldErrors = {};
  for (const [field, messages] of Object.entries(value.errors)) {
    if (Array.isArray(messages)) result[field] = messages.filter((m): m is string => typeof m === 'string');
  }
  return Object.keys(result).length ? result : null;
}

/** Builds the error for a failed reply: `status` is the HTTP status, `body` the parsed JSON (or text). */
export function errorFromResponse(status: number, body: unknown): ApiError {
  const envelope = isRecord(body) ? body : {};
  const serverMessage = typeof envelope.message === 'string' ? envelope.message : null;
  const listed = Array.isArray(envelope.errors) ? envelope.errors.filter((e): e is string => typeof e === 'string') : [];
  const fieldErrors = readFieldErrors(envelope.data) ?? readFieldErrors(envelope);
  const traceId = typeof envelope.traceId === 'string' ? envelope.traceId : null;

  let message: string = fallbackFor(status);
  if (status < 500) {
    const fieldMessages = fieldErrors ? Object.values(fieldErrors).flat() : [];
    const candidates = [serverMessage, ...listed, ...fieldMessages];
    const arabic = candidates.find(isArabic);
    const known = candidates
      .map((c) => (typeof c === 'string' ? KNOWN_ENGLISH[c.trim().toLowerCase()] : undefined))
      .find(Boolean);
    message = arabic ?? known ?? message;
  }

  return new ApiError({ kind: 'http', status, message, serverMessage, fieldErrors, serverErrors: listed, traceId });
}

/**
 * Native file transfers (expo-file-system) fail with text only, e.g. "Unable to download a file:
 * HTTP 401" (Android) or "...: response has status 401" (iOS). The status is read back so a
 * download gets the same session refresh and messages as any request.
 */
const NATIVE_HTTP_STATUS = /Unable to (?:download|upload) a file:.*?(?:HTTP|status:?)\s*(\d{3})/i;
/** OkHttp says "timeout" or "Read timed out"; iOS "The request timed out." */
const NATIVE_TIMEOUT = /\btimed?\s?out\b/i;

/** Turns anything thrown while talking to the server into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isRecord(error) || error instanceof Error) {
    const name = (error as { name?: unknown }).name;
    const code = (error as { code?: unknown }).code;
    const text = String((error as { message?: unknown }).message ?? '');
    if (name === 'AbortError') return new ApiError({ kind: 'cancelled', message: MESSAGES.cancelled });
    const status = NATIVE_HTTP_STATUS.exec(text)?.[1];
    if (status) return errorFromResponse(Number(status), null);
    if (name === 'TimeoutError' || code === 'ETIMEDOUT' || NATIVE_TIMEOUT.test(text)) {
      return new ApiError({ kind: 'timeout', message: MESSAGES.timeout });
    }
    if (error instanceof TypeError || /network/i.test(text)) {
      return new ApiError({ kind: 'network', message: MESSAGES.offline });
    }
  }
  return new ApiError({ kind: 'unknown', message: MESSAGES.unknown });
}
