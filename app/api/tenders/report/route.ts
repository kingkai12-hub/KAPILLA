import { NextResponse } from 'next/server';
import {
  getTenderUser,
  canManageTenders,
  canViewAllTenders,
  listTenderOwners,
  buildTenderReport,
} from '@/lib/tenders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALL_STAFF = 'All staff';

export async function POST(req: Request) {
  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { period, staffId, offset } = (await req.json()) as {
      period?: string;
      staffId?: string;
      offset?: number;
    };

    const validPeriod =
      period === 'month'
        ? 'month'
        : period === 'quarter'
          ? 'quarter'
          : period === 'year'
            ? 'year'
            : 'week';
    const validOffset = Math.min(0, Math.max(-12, Number(offset) || 0));
    const showAll = canViewAllTenders(user);

    let scopeUserId: string | undefined;
    let preparedBy: string | null;

    if (showAll) {
      scopeUserId = staffId || undefined;
      if (staffId) {
        const owners = await listTenderOwners();
        const chosen = owners.find((o) => o.id === staffId);
        preparedBy = chosen?.name ?? chosen?.email ?? ALL_STAFF;
      } else {
        preparedBy = ALL_STAFF;
      }
    } else {
      scopeUserId = user?.id;
      preparedBy = user?.name ?? user?.id ?? null;
    }

    const report = await buildTenderReport({
      period: validPeriod,
      createdById: scopeUserId,
      preparedBy,
      offset: validOffset,
    });

    return NextResponse.json(report);
  } catch (error) {
    console.error('[API tenders/report]', error);
    return NextResponse.json({ error: 'Failed to build report' }, { status: 500 });
  }
}
