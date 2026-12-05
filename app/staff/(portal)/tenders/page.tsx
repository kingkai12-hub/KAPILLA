import Link from 'next/link';
import { Gavel, Plus, BarChart3, Filter, Pencil, CalendarClock } from 'lucide-react';
import AccessRestricted from '@/components/AccessRestricted';
import { hasTenderAccess, listTenders, listCategories } from '@/lib/tenders';
import { TENDER_STATUSES, tenderStatusLabel } from '@/lib/tender-statuses';

export const dynamic = 'force-dynamic';

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30',
  SHORTLISTED:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30',
  WON: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30',
  LOST: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30',
  CANCELLED:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-navy-800 dark:text-navy-300 dark:border-navy-700',
};

function fmtDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function fmtMoney(value: number | null, currency: string): string {
  if (value == null) return '—';
  return `${currency} ${value.toLocaleString()}`;
}

export default async function TendersPage({
  searchParams,
}: {
  searchParams: Promise<{ categoryId?: string; status?: string; from?: string; to?: string }>;
}) {
  if (!(await hasTenderAccess())) {
    return <AccessRestricted message="You do not have access to the Tenders section." />;
  }

  const params = await searchParams;
  const filters = {
    categoryId: params.categoryId || undefined,
    status: params.status || undefined,
    from: params.from || undefined,
    to: params.to || undefined,
  };

  const [categories, tenders] = await Promise.all([listCategories(), listTenders(filters)]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight text-navy-900 dark:text-white">
            <span className="rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 p-2.5 shadow-soft">
              <Gavel className="h-6 w-6 text-white" />
            </span>
            Tenders
          </h1>
          <p className="mt-2 text-sm font-medium text-charcoal-muted dark:text-navy-300">
            Log every tender KAPILLA applies for, then track its outcome.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/staff/tenders/report"
            className="inline-flex items-center gap-2 rounded-xl border border-navy-100 bg-white px-4 py-2.5 text-sm font-semibold text-navy-800 transition-colors hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:hover:bg-navy-700"
          >
            <BarChart3 className="h-4 w-4" />
            Reports
          </Link>
          <Link
            href="/staff/tenders/new"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Log tender
          </Link>
        </div>
      </div>

      {/* Filters */}
      <form method="GET" action="/staff/tenders" className="glass rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-navy-700 dark:text-navy-200">
          <Filter className="h-4 w-4" />
          Filters
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            name="categoryId"
            defaultValue={filters.categoryId ?? ''}
            aria-label="Category"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            name="status"
            defaultValue={filters.status ?? ''}
            aria-label="Status"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          >
            <option value="">All statuses</option>
            {TENDER_STATUSES.map((status) => (
              <option key={status.key} value={status.key}>
                {status.label}
              </option>
            ))}
          </select>

          <input
            type="date"
            name="from"
            defaultValue={filters.from ?? ''}
            aria-label="From date"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          />
          <input
            type="date"
            name="to"
            defaultValue={filters.to ?? ''}
            aria-label="To date"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          />
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 dark:bg-navy-700 dark:hover:bg-navy-600"
          >
            Apply
          </button>
          <Link
            href="/staff/tenders"
            className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-charcoal-muted transition-colors hover:bg-navy-50 dark:text-navy-300 dark:hover:bg-navy-800"
          >
            Clear
          </Link>
        </div>
      </form>

      {/* List */}
      <div className="glass overflow-hidden rounded-2xl">
        {tenders.length === 0 ? (
          <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
            <div className="rounded-full bg-navy-50 p-4 dark:bg-navy-800">
              <CalendarClock className="h-8 w-8 text-navy-400" />
            </div>
            <div>
              <p className="font-semibold text-navy-900 dark:text-white">No tenders yet</p>
              <p className="mt-1 text-sm text-charcoal-muted dark:text-navy-300">
                Tap “Log tender” to record the first one.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden lg:block">
              <div className="grid grid-cols-[2fr_1.3fr_1fr_0.9fr_0.9fr_1fr_auto] gap-4 border-b border-navy-100 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-charcoal-muted dark:border-navy-800 dark:text-navy-300">
                <span>Tender</span>
                <span>Entity</span>
                <span>Category</span>
                <span>Submitted</span>
                <span>Deadline</span>
                <span>Bid value</span>
                <span>Status</span>
              </div>
              <ul className="divide-y divide-navy-100 dark:divide-navy-800">
                {tenders.map((tender) => (
                  <li
                    key={tender.id}
                    className="grid grid-cols-[2fr_1.3fr_1fr_0.9fr_0.9fr_1fr_auto] items-center gap-4 px-6 py-4 transition-colors hover:bg-navy-50/50 dark:hover:bg-navy-800/40"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/staff/tenders/${tender.id}`}
                        className="line-clamp-1 font-medium text-navy-900 hover:text-blue-600 dark:text-white"
                      >
                        {tender.title}
                      </Link>
                      {tender.referenceNo && (
                        <p className="truncate text-xs text-charcoal-muted dark:text-navy-300">
                          {tender.referenceNo}
                        </p>
                      )}
                    </div>
                    <span className="truncate text-sm text-charcoal-light dark:text-navy-200">
                      {tender.entity}
                    </span>
                    <span className="truncate text-sm text-charcoal-light dark:text-navy-200">
                      {tender.categoryName ?? '—'}
                    </span>
                    <span className="text-sm text-charcoal-light dark:text-navy-200">
                      {fmtDate(tender.submittedDate)}
                    </span>
                    <span className="text-sm text-charcoal-light dark:text-navy-200">
                      {fmtDate(tender.deadline)}
                    </span>
                    <span className="text-sm font-medium text-navy-900 dark:text-white">
                      {fmtMoney(tender.bidValue, tender.currency)}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_STYLES[tender.status] ?? STATUS_STYLES.CANCELLED
                        }`}
                      >
                        {tenderStatusLabel(tender.status)}
                      </span>
                      <Link
                        href={`/staff/tenders/${tender.id}`}
                        aria-label={`Edit ${tender.title}`}
                        className="rounded-lg p-1.5 text-charcoal-muted transition-colors hover:bg-navy-100 hover:text-navy-900 dark:hover:bg-navy-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </Link>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-navy-100 dark:divide-navy-800 lg:hidden">
              {tenders.map((tender) => (
                <li key={tender.id}>
                  <Link
                    href={`/staff/tenders/${tender.id}`}
                    className="block px-5 py-4 transition-colors hover:bg-navy-50/50 dark:hover:bg-navy-800/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-navy-900 dark:text-white">{tender.title}</p>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_STYLES[tender.status] ?? STATUS_STYLES.CANCELLED
                        }`}
                      >
                        {tenderStatusLabel(tender.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-charcoal-muted dark:text-navy-300">
                      {tender.entity}
                      {tender.categoryName ? ` · ${tender.categoryName}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-charcoal-muted dark:text-navy-400">
                      <span>Submitted {fmtDate(tender.submittedDate)}</span>
                      <span>Deadline {fmtDate(tender.deadline)}</span>
                      <span className="font-semibold text-navy-800 dark:text-navy-200">
                        {fmtMoney(tender.bidValue, tender.currency)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {tenders.length > 0 && (
        <p className="text-xs text-charcoal-muted dark:text-navy-300">
          Showing {tenders.length} tender{tenders.length === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}
