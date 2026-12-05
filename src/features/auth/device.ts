// The phone's id and name, sent at login and refresh. The server binds an account to one phone,
// so the id must stay the same across restarts and, where the OS allows, reinstalls (contract 3):
// - Android: the Android ID (same for this app's signing key until a factory reset).
// - iOS: a random id kept in the keychain, which outlives the app; "this device only", so a
//   backup restored onto a new iPhone counts as a new phone.
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type DeviceIdentity = { id: string; name: string | null };

const KEY = 'device-id';
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const MIN_ANDROID_ID = 8;

let cached: Promise<DeviceIdentity> | null = null;

function randomHex(length: number): string {
  let out = '';
  while (out.length < length) out += Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return out.slice(0, length);
}

async function keptRandomId(prefix: string): Promise<string> {
  const saved = await SecureStore.getItemAsync(KEY, KEYCHAIN);
  if (saved && saved.length >= 16 && saved.length <= 128) return saved;
  const id = `${prefix}-${randomHex(32)}`;
  await SecureStore.setItemAsync(KEY, id, KEYCHAIN);
  return id;
}

async function readId(): Promise<string> {
  if (Platform.OS === 'android') {
    let androidId = '';
    try {
      androidId = Application.getAndroidId() ?? '';
    } catch {
      androidId = '';
    }
    if (/^[0-9a-zA-Z]+$/.test(androidId) && androidId.length >= MIN_ANDROID_ID) {
      return `android-${androidId}`.padEnd(16, '0').slice(0, 128);
    }
    return keptRandomId('android');
  }
  return keptRandomId(Platform.OS);
}

function readName(): string | null {
  const name = Device.deviceName ?? ([Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || null);
  return name ? name.trim().slice(0, 150) : null;
}

export function deviceIdentity(): Promise<DeviceIdentity> {
  cached ??= readId()
    .then((id) => ({ id, name: readName() }))
    .catch((error: unknown) => {
      cached = null;
      throw error;
    });
  return cached;
}

/** Tests only. */
export function resetDeviceIdentityCache() {
  cached = null;
}
