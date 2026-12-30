/**
 * Tender tracker data layer.
 *
 * Staff log each tender KAPILLA applies for; the report groups those rows by
 * period (day / week / month / custom), category, entity and outcome.
 */

import { cookies } from 'next/headers';
import { db } from './db';
import { periodStart, periodRange, periodLabel, parsePeriod, type ReportPeriod } from './reports';
import { isTenderStatus, tenderStatusLabel } from './tender-statuses';

export { TENDER_STATUSES, tenderStatusLabel } from './tender-statuses';
export type { TenderStatus } from './tender-statuses';

const TIMEOUT_MS = 5000;

async function withTimeout<P>(promise: P, timeoutMs: number = TIMEOUT_MS): Promise<Awaited<P>> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), timeoutMs)),
  ]) as Promise<Awaited<P>>;
}

/* -------------------------------------------------------------------- access */

/**
 * Logging / editing tenders is restricted to executives and anyone an admin has
 * granted `canManageTenders`.
 */
export interface TenderUser {
  id: string;
  role: string;
  canManageTenders: boolean;
  name: string | null;
}

export async function getTenderUser(): Promise<TenderUser | null> {
  try {
    const cookieStore = await cookies();
    const userId = cookieStore.get('kapilla_uid')?.value;
    if (!userId) return null;
    const user = await withTimeout(
      db.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, canManageTenders: true, name: true },
      })
    );
    return user ?? null;
  } catch (error) {
    console.error('[TENDERS] access check failed', error);
    return null;
  }
}

export function canManageTenders(user: TenderUser | null): boolean {
  if (!user) return false;
  return ['ADMIN', 'MD', 'CEO'].includes(user.role) || user.canManageTenders;
}

/**
 * Seeing every staff member's tenders — and generating a combined report or
 * another person's report — is reserved for ADMIN.
 */
export function canViewAllTenders(user: TenderUser | null): boolean {
  return user?.role === 'ADMIN';
}

export async function hasTenderAccess(): Promise<boolean> {
  return canManageTenders(await getTenderUser());
}

/* --------------------------------------------------------------- categories */

export interface TenderCategorySummary {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

export async function listCategories(includeInactive = false): Promise<TenderCategorySummary[]> {
  try {
    return await withTimeout(
      db.tenderCategory.findMany({
        where: includeInactive ? undefined : { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, slug: true, isActive: true },
      })
    );
  } catch (error) {
    console.error('[TENDERS] category list failed', error);
    return [];
  }
}

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export async function createCategory(name: string): Promise<TenderCategorySummary | null> {
  const clean = name.trim();
  if (!clean) return null;
  try {
    return await withTimeout(
      db.tenderCategory.create({
        data: { name: clean, slug: slugify(clean) },
        select: { id: true, name: true, slug: true, isActive: true },
      })
    );
  } catch (error) {
    console.error('[TENDERS] category create failed', error);
    return null;
  }
}

/* ------------------------------------------------------------------ tenders */

export interface TenderRow {
  id: string;
  createdById: string;
  title: string;
  entity: string;
  referenceNo: string | null;
  source: string | null;
  categoryId: string | null;
  categoryName: string | null;
  publishedDate: string | null;
  deadline: string | null;
  submittedDate: string;
  bidValue: number | null;
  currency: string;
  status: string;
  awardedTo: string | null;
  resultDate: string | null;
  notes: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface TenderInput {
  title: string;
  entity: string;
  referenceNo?: string | null;
  source?: string | null;
  categoryId?: string | null;
  publishedDate?: string | null;
  deadline?: string | null;
  submittedDate?: string | null;
  bidValue?: number | string | null;
  currency?: string;
  status?: string;
  awardedTo?: string | null;
  resultDate?: string | null;
  notes?: string | null;
}

const tenderSelect = {
  id: true,
  createdById: true,
  title: true,
  entity: true,
  referenceNo: true,
  source: true,
  categoryId: true,
  publishedDate: true,
  deadline: true,
  submittedDate: true,
  bidValue: true,
  currency: true,
  status: true,
  awardedTo: true,
  resultDate: true,
  notes: true,
  createdAt: true,
  category: { select: { name: true } },
  createdBy: { select: { name: true, email: true } },
} as const;

interface RawTender {
  id: string;
  createdById: string;
  title: string;
  entity: string;
  referenceNo: string | null;
  source: string | null;
  categoryId: string | null;
  publishedDate: Date | null;
  deadline: Date | null;
  submittedDate: Date;
  bidValue: number | null;
  currency: string;
  status: string;
  awardedTo: string | null;
  resultDate: Date | null;
  notes: string | null;
  createdAt: Date;
  category: { name: string } | null;
  createdBy: { name: string | null; email: string } | null;
}

function toTenderRow(row: RawTender): TenderRow {
  return {
    id: row.id,
    createdById: row.createdById,
    title: row.title,
    entity: row.entity,
    referenceNo: row.referenceNo,
    source: row.source,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    publishedDate: row.publishedDate ? row.publishedDate.toISOString() : null,
    deadline: row.deadline ? row.deadline.toISOString() : null,
    submittedDate: row.submittedDate.toISOString(),
    bidValue: row.bidValue,
    currency: row.currency,
    status: row.status,
    awardedTo: row.awardedTo,
    resultDate: row.resultDate ? row.resultDate.toISOString() : null,
    notes: row.notes,
    createdByName: row.createdBy?.name ?? row.createdBy?.email ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseNumber(value?: number | string | null): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function endOfDay(value: string): Date {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

export interface TenderListFilters {
  categoryId?: string;
  status?: string;
  from?: string;
  to?: string;
  /** Scope the list to one staff member's own tenders. */
  createdById?: string;
}

function buildWhere(filters: TenderListFilters): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.status && isTenderStatus(filters.status)) where.status = filters.status;
  if (filters.createdById) where.createdById = filters.createdById;
  if (filters.from || filters.to) {
    const range: Record<string, Date> = {};
    if (filters.from) range.gte = new Date(filters.from);
    if (filters.to) range.lte = endOfDay(filters.to);
    where.submittedDate = range;
  }
  return where;
}

export async function listTenders(
  filters: TenderListFilters = {},
  limit = 500
): Promise<TenderRow[]> {
  try {
    const rows = await withTimeout(
      db.tender.findMany({
        where: buildWhere(filters),
        orderBy: { submittedDate: 'desc' },
        take: limit,
        select: tenderSelect,
      })
    );
    return rows.map(toTenderRow);
  } catch (error) {
    console.error('[TENDERS] list failed', error);
    return [];
  }
}

export interface TenderOwner {
  id: string;
  name: string | null;
  email: string;
}

/** Staff who have logged at least one tender — used by the ADMIN who sees all. */
export async function listTenderOwners(): Promise<TenderOwner[]> {
  try {
    return await withTimeout(
      db.user.findMany({
        where: { tenders: { some: {} } },
        orderBy: [{ name: 'asc' }, { email: 'asc' }],
        select: { id: true, name: true, email: true },
      })
    );
  } catch (error) {
    console.error('[TENDERS] owner list failed', error);
    return [];
  }
}

export async function getTender(id: string): Promise<TenderRow | null> {
  try {
    const row = await withTimeout(db.tender.findUnique({ where: { id }, select: tenderSelect }));
    return row ? toTenderRow(row) : null;
  } catch (error) {
    console.error('[TENDERS] get failed', error);
    return null;
  }
}

export interface TenderResult {
  ok: boolean;
  id?: string;
  error?: string;
}

function buildData(input: TenderInput) {
  const status = input.status && isTenderStatus(input.status) ? input.status : 'SUBMITTED';
  return {
    title: input.title.trim(),
    entity: input.entity.trim(),
    referenceNo: input.referenceNo?.trim() || null,
    source: input.source?.trim() || null,
    categoryId: input.categoryId || null,
    publishedDate: parseDate(input.publishedDate),
    deadline: parseDate(input.deadline),
    submittedDate: parseDate(input.submittedDate) ?? new Date(),
    bidValue: parseNumber(input.bidValue),
    currency: input.currency?.trim() || 'TZS',
    status,
    awardedTo: input.awardedTo?.trim() || null,
    resultDate: parseDate(input.resultDate),
    notes: input.notes?.trim() || null,
  };
}

export async function createTender(input: TenderInput, userId: string): Promise<TenderResult> {
  if (!input.title?.trim()) return { ok: false, error: 'Tender title is required' };
  if (!input.entity?.trim()) return { ok: false, error: 'Tendering entity is required' };
  try {
    const created = await withTimeout(
      db.tender.create({ data: { ...buildData(input), createdById: userId }, select: { id: true } })
    );
    return { ok: true, id: created.id };
  } catch (error) {
    console.error('[TENDERS] create failed', error);
    return { ok: false, error: 'Could not save the tender' };
  }
}

export async function updateTender(id: string, input: TenderInput): Promise<TenderResult> {
  if (!input.title?.trim()) return { ok: false, error: 'Tender title is required' };
  if (!input.entity?.trim()) return { ok: false, error: 'Tendering entity is required' };
  try {
    await withTimeout(db.tender.update({ where: { id }, data: buildData(input) }));
    return { ok: true, id };
  } catch (error) {
    console.error('[TENDERS] update failed', error);
    return { ok: false, error: 'Could not update the tender' };
  }
}

export async function deleteTender(id: string): Promise<TenderResult> {
  try {
    await withTimeout(db.tender.delete({ where: { id } }));
    return { ok: true, id };
  } catch (error) {
    console.error('[TENDERS] delete failed', error);
    return { ok: false, error: 'Could not delete the tender' };
  }
}

/* ------------------------------------------------------------------- report */

export interface TenderGroup {
  key: string;
  label: string;
  count: number;
  value: number;
  won: number;
}

export interface TenderReportTotals {
  total: number;
  submitted: number;
  shortlisted: number;
  won: number;
  lost: number;
  cancelled: number;
  totalValue: number;
  wonValue: number;
  /** Won / (won + lost), as a percentage. Null until a result is known. */
  winRate: number | null;
}

export interface TenderReport {
  period: ReportPeriod | 'custom';
  label: string;
  from: string | null;
  to: string;
  /** Name of the staff member the report is prepared for / by. */
  preparedBy: string | null;
  totals: TenderReportTotals;
  byCategory: TenderGroup[];
  byStatus: TenderGroup[];
  byEntity: TenderGroup[];
  rows: TenderRow[];
}

function groupBy(
  rows: TenderRow[],
  pick: (row: TenderRow) => { key: string; label: string }
): TenderGroup[] {
  const map = new Map<string, TenderGroup>();
  for (const row of rows) {
    const { key, label } = pick(row);
    const group = map.get(key) ?? { key, label, count: 0, value: 0, won: 0 };
    group.count += 1;
    group.value += row.bidValue ?? 0;
    if (row.status === 'WON') group.won += 1;
    map.set(key, group);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export interface TenderReportOptions {
  period?: string;
  from?: string;
  to?: string;
  categoryId?: string;
  status?: string;
  preparedBy?: string | null;
  /** Scope the report to one staff member's own tenders. */
  createdById?: string;
  /** Negative offset to look back: -1 = previous period, -2 = two ago, etc. */
  offset?: number;
}

export async function buildTenderReport(options: TenderReportOptions = {}): Promise<TenderReport> {
  const now = new Date();
  const customFrom = parseDate(options.from);
  const customTo = parseDate(options.to);
  const hasCustomDates = Boolean(customFrom || customTo);

  const parsedPeriod = parsePeriod(options.period);
  const period: ReportPeriod | 'custom' =
    hasCustomDates && parsedPeriod === 'all' ? 'custom' : parsedPeriod;
  const offset = options.offset ?? 0;

  let from: Date | null;
  let to: Date;
  if (hasCustomDates) {
    from = customFrom;
    to = customTo ?? now;
  } else if (offset !== 0) {
    const range = periodRange(period as ReportPeriod, offset);
    from = range.from;
    to = range.to;
  } else {
    from = periodStart(period as ReportPeriod);
    to = now;
  }

  const label =
    period !== 'custom'
      ? periodLabel(period as ReportPeriod)
      : `${(from ?? new Date(0)).toLocaleDateString()} → ${to.toLocaleDateString()}`;

  const rows = await listTenders({
    categoryId: options.categoryId,
    status: options.status,
    createdById: options.createdById,
    from: from ? from.toISOString() : undefined,
    to: hasCustomDates && customTo ? customTo.toISOString() : undefined,
  });

  // A preset period already filters by `from`; apply the upper bound here so the
  // in-memory rows match the window exactly.
  const windowRows = rows.filter((row) => {
    const at = new Date(row.submittedDate).getTime();
    if (from && at < from.getTime()) return false;
    if (at > to.getTime()) return false;
    return true;
  });

  const totals: TenderReportTotals = {
    total: windowRows.length,
    submitted: 0,
    shortlisted: 0,
    won: 0,
    lost: 0,
    cancelled: 0,
    totalValue: 0,
    wonValue: 0,
    winRate: null,
  };

  for (const row of windowRows) {
    if (row.status === 'SUBMITTED') totals.submitted += 1;
    else if (row.status === 'SHORTLISTED') totals.shortlisted += 1;
    else if (row.status === 'WON') totals.won += 1;
    else if (row.status === 'LOST') totals.lost += 1;
    else if (row.status === 'CANCELLED') totals.cancelled += 1;

    totals.totalValue += row.bidValue ?? 0;
    if (row.status === 'WON') totals.wonValue += row.bidValue ?? 0;
  }

  const decided = totals.won + totals.lost;
  totals.winRate = decided > 0 ? Math.round((totals.won / decided) * 1000) / 10 : null;

  return {
    period,
    label,
    from: from ? from.toISOString() : null,
    to: to.toISOString(),
    preparedBy: options.preparedBy ?? null,
    totals,
    byCategory: groupBy(windowRows, (row) => ({
      key: row.categoryId ?? 'uncategorised',
      label: row.categoryName ?? 'Uncategorised',
    })),
    byStatus: groupBy(windowRows, (row) => ({
      key: row.status,
      label: tenderStatusLabel(row.status),
    })),
    byEntity: groupBy(windowRows, (row) => ({ key: row.entity, label: row.entity })),
    rows: windowRows,
  };
}
