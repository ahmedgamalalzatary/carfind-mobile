import * as Application from 'expo-application';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { deviceIdentity, resetDeviceIdentityCache } from '@/features/auth/device';

const setOS = (os: 'ios' | 'android') => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

beforeEach(() => resetDeviceIdentityCache());

describe('deviceIdentity', () => {
  it('uses the Android ID on Android, which survives a reinstall', async () => {
    setOS('android');
    const { id, name } = await deviceIdentity();
    expect(id).toBe('android-a1b2c3d4e5f60718');
    expect(name).toBe('هاتف أحمد');
  });

  it('keeps one id in the keychain on iOS and reuses it', async () => {
    setOS('ios');
    const first = await deviceIdentity();
    resetDeviceIdentityCache();
    const second = await deviceIdentity();
    expect(first.id).toMatch(/^ios-[0-9a-f]{32}$/);
    expect(second.id).toBe(first.id);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('device-id', first.id, {
      keychainAccessible: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
    });
  });

  it('falls back to a kept random id when Android gives no id', async () => {
    setOS('android');
    jest.mocked(Application.getAndroidId).mockReturnValueOnce('');
    const { id } = await deviceIdentity();
    expect(id).toMatch(/^android-[0-9a-f]{32}$/);
  });

  it('always meets the server limits (16 to 128 characters)', async () => {
    setOS('android');
    jest.mocked(Application.getAndroidId).mockReturnValueOnce('abc');
    const { id } = await deviceIdentity();
    expect(id.length).toBeGreaterThanOrEqual(16);
    expect(id.length).toBeLessThanOrEqual(128);
  });
});
