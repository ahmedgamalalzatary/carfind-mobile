import { ApiError, MESSAGES, errorFromResponse, isArabic, toApiError } from '@/api/errors';

describe('errorFromResponse', () => {
  it('uses the server message when it is Arabic', () => {
    const error = errorFromResponse(403, {
      success: false,
      message: 'الحساب موقوف. تواصل مع الأدمن.',
      errors: ['الحساب موقوف. تواصل مع الأدمن.'],
      traceId: 't-1',
      statusCode: 403,
    });
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe('http');
    expect(error.status).toBe(403);
    expect(error.message).toBe('الحساب موقوف. تواصل مع الأدمن.');
    expect(error.traceId).toBe('t-1');
  });

  it('prefers an Arabic entry in errors over an English title', () => {
    const error = errorFromResponse(404, {
      success: false,
      message: 'Resource Not Found',
      errors: ['الملف غير موجود'],
    });
    expect(error.message).toBe('الملف غير موجود');
  });

  it('translates the known English messages', () => {
    const error = errorFromResponse(400, { success: false, message: 'Email or password is not correct' });
    expect(error.message).toBe('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  });

  it.each([
    [400, MESSAGES.badRequest],
    [401, MESSAGES.sessionExpired],
    [403, MESSAGES.forbidden],
    [404, MESSAGES.notFound],
    [409, MESSAGES.conflict],
    [413, MESSAGES.tooLarge],
    [429, MESSAGES.tooManyRequests],
    [500, MESSAGES.server],
    [503, MESSAGES.server],
  ])('falls back to the Arabic text for %i', (status, text) => {
    expect(errorFromResponse(status, { success: false, message: 'Failed' }).message).toBe(text);
  });

  it('never shows a server message on a 5xx', () => {
    expect(errorFromResponse(500, { message: 'خطأ داخلي في قاعدة البيانات' }).message).toBe(MESSAGES.server);
  });

  it('reads ASP.NET validation errors wrapped in the envelope', () => {
    const error = errorFromResponse(400, {
      success: false,
      message: 'Failed',
      data: { title: 'One or more validation errors occurred.', errors: { Email: ['البريد مطلوب'] } },
    });
    expect(error.message).toBe('البريد مطلوب');
    expect(error.fieldErrors).toEqual({ Email: ['البريد مطلوب'] });
  });

  it('copes with an empty or non-JSON body', () => {
    expect(errorFromResponse(404, null).message).toBe(MESSAGES.notFound);
    expect(errorFromResponse(502, '<html>Bad gateway</html>').message).toBe(MESSAGES.server);
  });
});

describe('toApiError', () => {
  it('reads native transfer timeouts (Android: "Unable to upload a file: timeout")', () => {
    expect(toApiError(new Error('Unable to upload a file: timeout')).kind).toBe('timeout');
    expect(toApiError(new Error('Unable to download a file: Read timed out')).kind).toBe('timeout');
  });

  it('keeps the HTTP status of a failed native download', () => {
    expect(toApiError(new Error('Unable to download a file: HTTP 401'))).toMatchObject({ kind: 'http', status: 401 });
    expect(toApiError(new Error('Unable to download a file: response has status 404'))).toMatchObject({
      kind: 'http',
      status: 404,
      message: MESSAGES.notFound,
    });
    expect(toApiError(new Error('Unable to download a file: server returned HTTP 500'))).toMatchObject({ status: 500 });
  });

  it('keeps an ApiError as it is', () => {
    const error = new ApiError({ kind: 'http', status: 404, message: 'x' });
    expect(toApiError(error)).toBe(error);
  });

  it('turns an abort into a cancelled error', () => {
    const abort = new Error('Aborted');
    abort.name = 'AbortError';
    const error = toApiError(abort);
    expect(error.kind).toBe('cancelled');
    expect(error.message).toBe(MESSAGES.cancelled);
  });

  it('turns a failed fetch into a no-internet error', () => {
    const error = toApiError(new TypeError('Network request failed'));
    expect(error.kind).toBe('network');
    expect(error.message).toBe(MESSAGES.offline);
  });

  it('never shows a raw exception', () => {
    const error = toApiError(new Error('undefined is not a function'));
    expect(error.kind).toBe('unknown');
    expect(error.message).toBe(MESSAGES.unknown);
  });
});

describe('isArabic', () => {
  it('spots Arabic letters', () => {
    expect(isArabic('ملف 1')).toBe(true);
    expect(isArabic('File 1')).toBe(false);
    expect(isArabic(null)).toBe(false);
  });
});
