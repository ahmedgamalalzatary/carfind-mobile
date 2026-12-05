import { ApiError, MESSAGES, errorFromResponse } from '@/api/errors';
import { AUTH_MESSAGES, describeAuthError } from '@/features/auth/errors';

describe('describeAuthError', () => {
  it('spots the device-bound refusal', () => {
    const error = errorFromResponse(403, { message: 'الحساب ده مربوط بجهاز تاني. اطلب من الأدمن يفك ارتباط الجهاز.' });
    expect(describeAuthError(error)).toEqual({ kind: 'deviceBound', message: AUTH_MESSAGES.deviceBound });
  });

  it('spots a disabled account', () => {
    const error = errorFromResponse(403, { message: 'الحساب موقوف. تواصل مع الأدمن.' });
    expect(describeAuthError(error)).toEqual({ kind: 'disabled', message: AUTH_MESSAGES.disabled });
  });

  it('gives wrong credentials their own message', () => {
    const error = errorFromResponse(400, { message: 'Email or password is not correct' });
    expect(describeAuthError(error)).toEqual({ kind: 'wrongCredentials', message: AUTH_MESSAGES.wrongCredentials });
  });

  it('keeps every other error as the client worded it', () => {
    const offline = new ApiError({ kind: 'network', message: MESSAGES.offline });
    expect(describeAuthError(offline)).toEqual({ kind: 'other', message: MESSAGES.offline });
    expect(describeAuthError(new Error('boom'))).toEqual({ kind: 'other', message: MESSAGES.unknown });
  });
});
