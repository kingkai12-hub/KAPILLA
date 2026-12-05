import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sendEmail, emailTemplates } from '@/lib/email';
import { sendWelcomeSMS } from '@/lib/sms';
import { hashPassword } from '@/lib/auth';
import { requireAuth, requireRole } from '@/lib/auth';
import { SITE_URL } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADMIN_ROLES = ['ADMIN'];

async function generateWorkId() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  for (let i = 0; i < 5; i++) {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const candidate = `KPL-WRK-${yy}${mm}-${suffix}`;
    const exists = await db.user.findUnique({ where: { workId: candidate } });
    if (!exists) return candidate;
  }
  return `KPL-WRK-${Date.now().toString().slice(-6)}`;
}

// GET: List all users (ADMIN only)
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  if (!requireRole(auth.user!, ADMIN_ROLES)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  try {
    const users = await db.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        workId: true,
        phoneNumber: true,
        isDisabled: true,
        canViewReports: true,
        canViewInvoices: true,
        canManageTenders: true,
        lastActive: true,
        createdAt: true,
        // Exclude password
      },
    });
    return NextResponse.json(users);
  } catch (_error) {
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
  }
}

// POST: Create new user (ADMIN only)
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  if (!requireRole(auth.user!, ADMIN_ROLES)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  try {
    const body = await req.json();
    const {
      name,
      email,
      password,
      role,
      workId,
      phoneNumber,
      isDisabled,
      canViewReports,
      canViewInvoices,
      canManageTenders,
    } = body;

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 });
    }

    const existingUser = await db.user.findUnique({ where: { email } });
    if (existingUser) {
      return NextResponse.json({ error: 'User with this email already exists' }, { status: 409 });
    }

    if (workId) {
      const existingWorkId = await db.user.findUnique({ where: { workId } });
      if (existingWorkId) {
        return NextResponse.json({ error: 'Work ID already exists' }, { status: 409 });
      }
    }

    const finalWorkId = workId || (await generateWorkId());
    const hashedPassword = await hashPassword(password);

    const newUser = await db.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: role || 'STAFF',
        workId: finalWorkId,
        phoneNumber: phoneNumber || null,
        isDisabled: !!isDisabled,
        canViewReports: !!canViewReports,
        canViewInvoices: !!canViewInvoices,
        canManageTenders: !!canManageTenders,
      },
    });

    // Send welcome email to new user
    try {
      const welcomeTemplate = emailTemplates.welcomeEmail(name, password);
      await sendEmail({
        to: email,
        ...welcomeTemplate,
      });

      // Also notify admin about new user creation
      const adminEmail = process.env.ADMIN_EMAIL || 'info@kapillagroup.co.tz';
      await sendEmail({
        to: adminEmail,
        subject: `New Staff Account Created - ${name}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
              <h1 style="color: white; margin: 0; font-size: 28px;">New Staff Account</h1>
              <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">Kapilla Group Ltd</p>
            </div>
            
            <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
              <h2 style="color: #333; margin-bottom: 20px;">Account Details:</h2>
              <div style="background: white; padding: 20px; border-left: 4px solid #667eea; margin: 20px 0; border-radius: 5px;">
                <p style="margin: 0; font-size: 16px; font-weight: bold; color: #333;">Name: ${name}</p>
                <p style="margin: 10px 0 0 0; font-size: 14px; color: #666;">Email: ${email}</p>
                <p style="margin: 10px 0 0 0; font-size: 14px; color: #666;">Role: ${role || 'STAFF'}</p>
                <p style="margin: 10px 0 0 0; font-size: 14px; color: #666;">Work ID: ${finalWorkId}</p>
                <p style="margin: 10px 0 0 0; font-size: 14px; color: #666;">Phone: ${phoneNumber || 'Not provided'}</p>
                <p style="margin: 10px 0 0 0; font-size: 14px; color: #667eea; font-weight: bold;">Status: ${isDisabled ? 'DISABLED' : 'ACTIVE'}</p>
              </div>
              
              <div style="text-align: center; margin-top: 30px;">
                <a href="${SITE_URL}/staff/admin/users" 
                   style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 25px; display: inline-block; font-weight: bold;">
                  View in Staff Portal
                </a>
              </div>
            </div>
          </div>
        `,
      });
    } catch (emailError) {
      console.error('Failed to send welcome email:', emailError);
      // Don't fail the user creation if email fails
    }

    // Send welcome SMS with the login credentials (if a phone number was given)
    if (phoneNumber) {
      try {
        await sendWelcomeSMS(phoneNumber, name, email, password);
      } catch (smsError) {
        console.error('Failed to send welcome SMS:', smsError);
        // Don't fail the user creation if SMS fails
      }
    }

    const { password: _, ...userWithoutPassword } = newUser;
    return NextResponse.json(userWithoutPassword);
  } catch (error: unknown) {
    console.error('Create User Error:', error);
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code: string }).code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'Unique constraint violation. Email or Work ID already exists.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}

// PUT: Update user (ADMIN only)
export async function PUT(req: Request) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  if (!requireRole(auth.user!, ADMIN_ROLES)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  try {
    const body = await req.json();
    const {
      id,
      name,
      email,
      role,
      password,
      workId,
      phoneNumber,
      isDisabled,
      canViewReports,
      canViewInvoices,
      canManageTenders,
    } = body;

    const data: Record<string, unknown> = { name, email, role, workId, phoneNumber };
    if (password) data.password = await hashPassword(password);
    if (typeof canViewReports === 'boolean') data.canViewReports = canViewReports;
    if (typeof canViewInvoices === 'boolean') data.canViewInvoices = canViewInvoices;
    if (typeof canManageTenders === 'boolean') data.canManageTenders = canManageTenders;
    if (typeof isDisabled === 'boolean') {
      // Prevent disabling executive/admin accounts to avoid lockout
      const target = await db.user.findUnique({ where: { id } });
      if (target && ['ADMIN', 'MD', 'CEO'].includes(target.role) && isDisabled) {
        return NextResponse.json(
          { error: 'Cannot disable an Executive/Admin account' },
          { status: 403 }
        );
      }
      data.isDisabled = isDisabled;
    }

    const updatedUser = await db.user.update({
      where: { id },
      data,
    });

    const { password: _, ...userWithoutPassword } = updatedUser;
    return NextResponse.json(userWithoutPassword);
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code: string }).code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'Unique constraint violation. Email or Work ID already exists.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

// DELETE: Remove user (ADMIN only)
export async function DELETE(req: Request) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  if (!requireRole(auth.user!, ADMIN_ROLES)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID required' }, { status: 400 });
    }

    const userToDelete = await db.user.findUnique({ where: { id } });
    if (!userToDelete) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (['ADMIN', 'MD', 'CEO'].includes(userToDelete.role)) {
      return NextResponse.json(
        { error: 'Cannot delete an Executive/Admin account' },
        { status: 403 }
      );
    }

    try {
      await db.user.delete({ where: { id } });
      return NextResponse.json({ success: true });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code: string }).code === 'P2003'
      ) {
        return NextResponse.json(
          {
            error:
              'Cannot delete: user has related records (e.g., shipments, documents, requests). Remove or reassign related data first.',
          },
          { status: 409 }
        );
      }
      throw error;
    }
  } catch (error: unknown) {
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }
}
