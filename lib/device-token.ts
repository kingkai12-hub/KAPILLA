import crypto from 'crypto';

/**
 * A "remember this device" secret for biometric sign-in. The raw value is
 * returned to the phone once and never stored server-side; only its hash is
 * kept, so a database leak cannot be replayed as a login.
 */
export function generateDeviceToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashDeviceToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
