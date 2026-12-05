-- "Remember this device" secrets for biometric sign-in in the Android app.
-- A raw token lives only in the phone's Keystore-encrypted storage; the server
-- keeps its SHA-256 hash here, so the password is never stored on the device.
-- Run this once in the Supabase SQL editor, then `prisma generate`.

CREATE TABLE IF NOT EXISTS "DeviceCredential" (
  "id"         TEXT NOT NULL PRIMARY KEY,
  "userId"     TEXT NOT NULL,
  "tokenHash"  TEXT NOT NULL UNIQUE,
  "label"      TEXT,
  "lastUsedAt" TIMESTAMP,
  "revokedAt"  TIMESTAMP,
  "createdAt"  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeviceCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "DeviceCredential_userId_idx" ON "DeviceCredential"("userId");
