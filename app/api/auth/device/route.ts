import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { generateDeviceToken, hashDeviceToken } from '@/lib/device-token';

export const runtime = 'nodejs';

/**
 * Enrol this device for biometric sign-in. Called by the app right after a
 * successful password login. Returns the raw token exactly once — the phone
 * stores it in Keystore-encrypted storage and the server keeps only its hash.
 */
export async function POST(req: Request) {
  try {
    const session = await getSession(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!db || !db.deviceCredential) {
      return NextResponse.json({ error: 'Database connection error.' }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const label =
      typeof body?.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 80) : null;

    const token = generateDeviceToken();
    await db.deviceCredential.create({
      data: { userId: session.id, tokenHash: hashDeviceToken(token), label },
    });

    return NextResponse.json({ token });
  } catch (error) {
    console.error('[AUTH_DEVICE_ENROLL]', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * Revoke a device. With a `token` only that device is removed; without one every
 * device for the signed-in user is revoked (e.g. "sign out everywhere").
 */
export async function DELETE(req: Request) {
  try {
    const session = await getSession(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token : '';

    if (token) {
      await db.deviceCredential.deleteMany({
        where: { userId: session.id, tokenHash: hashDeviceToken(token) },
      });
    } else {
      await db.deviceCredential.updateMany({
        where: { userId: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[AUTH_DEVICE_REVOKE]', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
