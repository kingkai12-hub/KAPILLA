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

/** Parse a period value (from the picker) into { from, to } ISO strings. */
function parsePeriodRange(period: string, value: string): { from?: string; to?: string } {
  if (!value) return {};

  if (period === 'week') {
    // value = "2026-W52" — ISO week
    const match = value.match(/^(\d{4})-W(\d{2})$/);
    if (!match) return {};
    const year = parseInt(match[1], 10);
    const week = parseInt(match[2], 10);
    // Find Monday of that ISO week
    const jan4 = new Date(year, 0, 4);
    const jan4Day = (jan4.getDay() + 6) % 7;
    const week1Monday = new Date(jan4);
    week1Monday.setDate(jan4.getDate() - jan4Day);
    const from = new Date(week1Monday);
    from.setDate(from.getDate() + (week - 1) * 7);
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    return { from: from.toISOString(), to: to.toISOString() };
  }

  if (period === 'month') {
    // value = "2026-12"
    const [y, m] = value.split('-').map(Number);
    if (!y || !m) return {};
    const from = new Date(y, m - 1, 1);
    const to = new Date(y, m, 0, 23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
  }

  if (period === 'quarter') {
    // value = "2026-Q4"
    const match = value.match(/^(\d{4})-Q([1-4])$/);
    if (!match) return {};
    const year = parseInt(match[1], 10);
    const q = parseInt(match[2], 10);
    const startMonth = (q - 1) * 3;
    const from = new Date(year, startMonth, 1);
    const to = new Date(year, startMonth + 3, 0, 23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
  }

  if (period === 'year') {
    const year = parseInt(value, 10);
    if (!year) return {};
    const from = new Date(year, 0, 1);
    const to = new Date(year, 11, 31, 23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
  }

  return {};
}

export async function POST(req: Request) {
  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { period, periodValue, staffId } = (await req.json()) as {
      period?: string;
      periodValue?: string;
      staffId?: string;
    };

    const validPeriod =
      period === 'month'
        ? 'month'
        : period === 'quarter'
          ? 'quarter'
          : period === 'year'
            ? 'year'
            : 'week';

    const { from, to } = parsePeriodRange(validPeriod, periodValue ?? '');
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
      from,
      to,
      createdById: scopeUserId,
      preparedBy,
    });

    return NextResponse.json(report);
  } catch (error) {
    console.error('[API tenders/report]', error);
    return NextResponse.json({ error: 'Failed to build report' }, { status: 500 });
  }
}
