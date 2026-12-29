import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  getTenderUser,
  canManageTenders,
  canViewAllTenders,
  getTender,
  updateTender,
  deleteTender,
  type TenderInput,
} from '@/lib/tenders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Staff may only touch their own tenders; ADMIN may touch anyone's. */
async function ownsOrAdmin(id: string): Promise<{ ok: boolean; status?: number }> {
  const user = await getTenderUser();
  if (!canManageTenders(user)) return { ok: false, status: 403 };
  if (canViewAllTenders(user)) return { ok: true };

  const tender = await getTender(id);
  if (!tender) return { ok: false, status: 404 };
  if (tender.createdById !== user?.id) return { ok: false, status: 403 };
  return { ok: true };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  const check = await ownsOrAdmin(id);
  if (!check.ok) {
    return NextResponse.json(
      { error: check.status === 404 ? 'Not found' : 'Forbidden' },
      { status: check.status ?? 403 }
    );
  }

  const tender = await getTender(id);
  if (!tender) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ tender });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  const check = await ownsOrAdmin(id);
  if (!check.ok) {
    return NextResponse.json(
      { error: check.status === 404 ? 'Not found' : 'Forbidden' },
      { status: check.status ?? 403 }
    );
  }

  try {
    const body = (await req.json()) as TenderInput;
    const result = await updateTender(id, body);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, id: result.id });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  const check = await ownsOrAdmin(id);
  if (!check.ok) {
    return NextResponse.json(
      { error: check.status === 404 ? 'Not found' : 'Forbidden' },
      { status: check.status ?? 403 }
    );
  }

  const result = await deleteTender(id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
