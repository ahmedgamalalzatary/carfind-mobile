// The session on the phone: tokens live in secure storage (Keychain / Android Keystore), never in
// plain AsyncStorage.
import * as SecureStore from 'expo-secure-store';

import { isRole, type Session } from './types';

const KEY = 'session';
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function parse(raw: string): Session | null {
  try {
    const value = JSON.parse(raw) as Partial<Session> | null;
    const user = value?.user;
    if (
      !value ||
      !isText(value.accessToken) ||
      !isText(value.refreshToken) ||
      !isText(value.accessExpiresAt) ||
      !isText(value.refreshExpiresAt) ||
      !user ||
      !isText(user.id) ||
      typeof user.fullName !== 'string' ||
      !isRole(user.role) ||
      !(user.subscriptionExpiresAt === null || typeof user.subscriptionExpiresAt === 'string')
    ) {
      return null;
    }
    return value as Session;
  } catch {
    return null;
  }
}

export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (!raw) return null;
  const session = parse(raw);
  if (!session) await SecureStore.deleteItemAsync(KEY, OPTIONS);
  return session;
}

export function saveSession(session: Session): Promise<void> {
  return SecureStore.setItemAsync(KEY, JSON.stringify(session), OPTIONS);
}

export function clearSession(): Promise<void> {
  return SecureStore.deleteItemAsync(KEY, OPTIONS);
}
