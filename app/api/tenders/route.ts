import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  getTenderUser,
  canManageTenders,
  canViewAllTenders,
  listTenders,
  createTender,
  type TenderInput,
} from '@/lib/tenders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const tenders = await listTenders({
    categoryId: searchParams.get('categoryId') ?? undefined,
    status: searchParams.get('status') ?? undefined,
    from: searchParams.get('from') ?? undefined,
    to: searchParams.get('to') ?? undefined,
    // Staff only ever see the tenders they logged; ADMIN sees everyone's.
    createdById: canViewAllTenders(user) ? undefined : (user?.id ?? 'none'),
  });

  return NextResponse.json({ tenders });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as TenderInput;
    const result = await createTender(body, user!.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
