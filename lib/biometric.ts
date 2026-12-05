/**
 * Biometric sign-in helpers for the Kapilla Android shell.
 *
 * The phone keeps only an opaque "device token" in Android's Keystore-encrypted
 * storage. After a normal password login the app asks the server for that token
 * once; from then on the fingerprint prompt unlocks it and the server trades it
 * back for a session. The password itself is never written to the device.
 *
 * Everything is guarded by `isNativeShell()` and wrapped in try/catch, so a
 * shell built before these plugins existed (or the plain web app) simply sees
 * biometric as unavailable instead of throwing.
 */

import { isNativeShell } from '@/lib/native-file';

const TOKEN_KEY = 'device_token';
const KEY_PREFIX = 'kapilla_biometric_';

export type BiometricAvailability =
  | { available: true; label: string }
  | { available: false; code: string };

async function biometricModule() {
  return import('@aparajita/capacitor-biometric-auth');
}

async function storageModule() {
  const mod = await import('@aparajita/capacitor-secure-storage');
  // Namespaces this app's items so a blanket clear() can never touch other apps.
  await mod.SecureStorage.setKeyPrefix(KEY_PREFIX);
  return mod.SecureStorage;
}

/** Human-friendly name for the strongest enrolled biometry. */
function biometryLabel(type: number): string {
  // BiometryType: 1 touchId, 2 faceId, 3 fingerprint, 4 face, 5 iris
  switch (type) {
    case 2:
      return 'Face ID';
    case 4:
      return 'Face';
    case 5:
      return 'Iris';
    default:
      return 'Fingerprint';
  }
}

/** True when this device can offer biometric sign-in right now. */
export async function checkBiometricAvailability(): Promise<BiometricAvailability> {
  if (!isNativeShell()) return { available: false, code: 'not_native' };
  try {
    const { BiometricAuth } = await biometricModule();
    const result = await BiometricAuth.checkBiometry();
    if (!result.isAvailable) {
      return { available: false, code: result.code || 'not_available' };
    }
    return { available: true, label: biometryLabel(result.biometryType) };
  } catch (error) {
    console.error('[biometric] availability check failed', error);
    return { available: false, code: 'error' };
  }
}

/** Show the system biometric prompt. Resolves false on cancel or failure. */
export async function authenticateBiometric(reason: string): Promise<boolean> {
  if (!isNativeShell()) return false;
  try {
    const { BiometricAuth, AndroidBiometryStrength } = await biometricModule();
    await BiometricAuth.authenticate({
      reason,
      cancelTitle: 'Cancel',
      androidTitle: 'Biometric sign-in',
      androidSubtitle: reason,
      allowDeviceCredential: false,
      androidBiometryStrength: AndroidBiometryStrength.strong,
    });
    return true;
  } catch (error) {
    console.error('[biometric] authentication failed', error);
    return false;
  }
}

/** Read the device token from secure storage, or null if it was never enrolled. */
export async function getStoredDeviceToken(): Promise<string | null> {
  if (!isNativeShell()) return null;
  try {
    const storage = await storageModule();
    const value = await storage.get(TOKEN_KEY);
    return typeof value === 'string' && value.length > 0 ? value : null;
  } catch (error) {
    console.error('[biometric] could not read device token', error);
    return null;
  }
}

export async function hasStoredDeviceToken(): Promise<boolean> {
  return (await getStoredDeviceToken()) !== null;
}

export async function storeDeviceToken(token: string): Promise<void> {
  const storage = await storageModule();
  await storage.set(TOKEN_KEY, token);
}

export async function clearDeviceToken(): Promise<void> {
  try {
    const storage = await storageModule();
    await storage.remove(TOKEN_KEY);
  } catch (error) {
    console.error('[biometric] could not clear device token', error);
  }
}
