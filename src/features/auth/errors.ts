// Login and refresh refusals, each with its own message (contract 3): wrong credentials, disabled
// account, and an account bound to another phone. The server words the last two in colloquial
// Arabic; the app shows its own wording and the device case opens a help dialog.
import { ApiError, toApiError } from '@/api/errors';
import { BRAND } from '@/config/brand';

export const AUTH_MESSAGES = {
  wrongCredentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  disabled: 'عذراً، هذا الحساب معطل حالياً من قِبل إدارة النظام. تواصل مع المشرف.',
  deviceBound: 'هذا الحساب مرتبط بهاتف آخر. يجب أن يعيد المشرف تعيين الجهاز قبل الدخول من هذا الهاتف.',
} as const;

export type AuthProblem = {
  kind: 'wrongCredentials' | 'disabled' | 'deviceBound' | 'other';
  message: string;
};

export function describeAuthError(error: unknown): AuthProblem {
  const apiError: ApiError = toApiError(error);
  const server = apiError.serverMessage ?? '';
  if (apiError.kind === 'http' && apiError.status === 403) {
    if (/جهاز/.test(server)) return { kind: 'deviceBound', message: AUTH_MESSAGES.deviceBound };
    if (/موقوف|معطل/.test(server)) return { kind: 'disabled', message: AUTH_MESSAGES.disabled };
  }
  if (apiError.kind === 'http' && /email or password/i.test(server)) {
    return { kind: 'wrongCredentials', message: AUTH_MESSAGES.wrongCredentials };
  }
  return { kind: 'other', message: apiError.message };
}

/** The ready message the user sends their admin to free the account (contract 3). */
export function deviceResetRequest(email: string): string {
  return [
    'السلام عليكم،',
    `أرجو إعادة تعيين الجهاز المرتبط بحسابي في تطبيق ${BRAND.nameAr} (${email.trim()})،`,
    'حتى أتمكن من تسجيل الدخول من هاتفي الحالي. شكراً لك.',
  ].join('\n');
}
