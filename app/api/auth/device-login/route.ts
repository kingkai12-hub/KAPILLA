import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { hashDeviceToken } from '@/lib/device-token';
import { loginRateLimit, getClientIp } from '@/lib/ratelimit';

export const runtime = 'nodejs';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 8,
};

/**
 * Exchange a stored device token for a normal session. The app calls this after
 * the fingerprint prompt succeeds; the token itself was issued by
 * `/api/auth/device` at enrolment time and is verified here against its hash.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const { success, limit, remaining, reset } = await loginRateLimit.limit(ip);

    if (!success) {
      return NextResponse.json(
        {
          error: 'Too many attempts. Please try again later.',
          retryAfter: new Date(reset).toISOString(),
        },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': limit.toString(),
            'X-RateLimit-Remaining': remaining.toString(),
            'X-RateLimit-Reset': reset.toString(),
          },
        }
      );
    }

    if (!db || !db.deviceCredential) {
      return NextResponse.json({ error: 'Database connection error.' }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token : '';
    if (!token) {
      return NextResponse.json({ error: 'Missing device token' }, { status: 400 });
    }

    const credential = await db.deviceCredential.findUnique({
      where: { tokenHash: hashDeviceToken(token) },
    });

    if (!credential || credential.revokedAt) {
      return NextResponse.json(
        { error: 'This device is not recognised. Please sign in with your password.' },
        { status: 401 }
      );
    }

    const user = await db.user.findUnique({ where: { id: credential.userId } });
    if (!user || user.isDisabled) {
      return NextResponse.json({ error: 'Account unavailable. Contact admin.' }, { status: 403 });
    }

    await db.deviceCredential.update({
      where: { id: credential.id },
      data: { lastUsedAt: new Date() },
    });

    const { password: _pwd, ...userWithoutPassword } = user;
    const res = NextResponse.json(userWithoutPassword);
    res.cookies.set('kapilla_auth', '1', cookieOptions);
    res.cookies.set('kapilla_uid', user.id, cookieOptions);
    res.cookies.set('kapilla_session', '', { ...cookieOptions, maxAge: 0 });

    return res;
  } catch (error) {
    console.error('[AUTH_DEVICE_LOGIN]', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
