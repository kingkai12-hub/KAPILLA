import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { hasTenderAccess, listCategories, createCategory } from '@/lib/tenders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORY_ADMIN_ROLES = ['ADMIN', 'MD', 'CEO'];

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  if (!(await hasTenderAccess())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const categories = await listCategories();
  return NextResponse.json({ categories });
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  // Only executives may extend the shared category list.
  if (!CATEGORY_ADMIN_ROLES.includes(auth.user!.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name : '';
    const category = await createCategory(name);
    if (!category) return NextResponse.json({ error: 'Invalid category name' }, { status: 400 });
    return NextResponse.json({ category }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
