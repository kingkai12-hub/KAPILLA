import Link from 'next/link';
import { ArrowLeft, Gavel, TrendingUp, Wallet, Award, FileWarning } from 'lucide-react';
import AccessRestricted from '@/components/AccessRestricted';
import PrintButton from '@/components/PrintButton';
import TenderReportPdfButton from '@/components/TenderReportPdfButton';
import { getTenderUser, canManageTenders, listCategories, buildTenderReport } from '@/lib/tenders';
import { REPORT_PERIODS, type ReportPeriod } from '@/lib/reports';
import { TENDER_STATUSES, tenderStatusLabel } from '@/lib/tender-statuses';

export const dynamic = 'force-dynamic';

const COMPANY_NAME = 'KAPILLA GROUP LTD';

const PERIOD_WORD: Record<string, string> = {
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
  quarter: 'Quarterly',
  year: 'Yearly',
  all: '',
};

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED: 'bg-blue-50 text-blue-700 ring-blue-200',
  SHORTLISTED: 'bg-amber-50 text-amber-700 ring-amber-200',
  WON: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  LOST: 'bg-rose-50 text-rose-700 ring-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function ordinal(n: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]}`;
}

function fmtDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** e.g. "28TH DECEMBER, 2026" */
function fmtLongDate(value: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  const day = ordinal(d.getDate()).toUpperCase();
  const month = d.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase();
  return `${day} ${month}, ${d.getFullYear()}`;
}

function buildQuery(base: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(base)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function periodHref(
  period: ReportPeriod,
  extra: { categoryId?: string; status?: string } = {}
): string {
  return `/staff/tenders/report${buildQuery({ period, ...extra })}`;
}

export default async function TenderReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    from?: string;
    to?: string;
    categoryId?: string;
    status?: string;
  }>;
}) {
  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return <AccessRestricted message="You do not have access to the Tenders section." />;
  }

  const params = await searchParams;
  const from = params.from || undefined;
  const to = params.to || undefined;
  const categoryId = params.categoryId || undefined;
  const status = params.status || undefined;
  const periodParam = params.period as ReportPeriod | undefined;
  const isCustom = Boolean(from || to);

  const [categories, report] = await Promise.all([
    listCategories(),
    buildTenderReport({
      period: periodParam,
      from,
      to,
      categoryId,
      status,
      preparedBy: user?.name ?? null,
    }),
  ]);

  const { totals } = report;
  const cards = [
    {
      label: 'Total tenders',
      value: String(totals.total),
      icon: Gavel,
      tone: 'text-navy-900 dark:text-white',
    },
    {
      label: 'Won',
      value: String(totals.won),
      icon: Award,
      tone: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Win rate',
      value: totals.winRate != null ? `${totals.winRate}%` : '—',
      icon: TrendingUp,
      tone: 'text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Total bid value',
      value: totals.totalValue.toLocaleString(),
      icon: Wallet,
      tone: 'text-navy-900 dark:text-white',
    },
  ];

  const periodWord = PERIOD_WORD[report.period] ?? '';
  const docTitle = `${periodWord} Tender Application Report`.trim().toUpperCase();
  const reportingRange = report.from
    ? `${fmtLongDate(report.from)} TO ${fmtLongDate(report.to)}`
    : 'ALL TIME';
  const reportDate = fmtLongDate(new Date());

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/staff/tenders"
        className="inline-flex items-center gap-2 text-sm font-semibold text-charcoal-muted transition-colors hover:text-blue-600 print:hidden dark:text-navy-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to tenders
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between print:hidden">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-black tracking-tight text-navy-900 dark:text-white">
            <span className="rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 p-2.5 shadow-soft">
              <Gavel className="h-6 w-6 text-white" />
            </span>
            Tender Report
          </h1>
          <p className="mt-2 text-sm font-medium text-charcoal-muted dark:text-navy-300">
            Period:{' '}
            <span className="font-semibold text-navy-800 dark:text-navy-100">{report.label}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <TenderReportPdfButton report={report} />
          <PrintButton label="Print" />
        </div>
      </div>

      {/* Period selector */}
      <div className="glass space-y-4 rounded-2xl p-5 print:hidden">
        <div className="flex flex-wrap gap-2">
          {REPORT_PERIODS.map((option) => {
            const active = !isCustom && (periodParam ?? 'all') === option.key;
            return (
              <Link
                key={option.key}
                href={periodHref(option.key, { categoryId, status })}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-navy-800 text-white dark:bg-accent dark:text-navy-900'
                    : 'bg-navy-50 text-charcoal-muted hover:bg-navy-100 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700'
                }`}
              >
                {option.label}
              </Link>
            );
          })}
        </div>

        <form
          method="GET"
          action="/staff/tenders/report"
          className="grid grid-cols-1 gap-3 border-t border-navy-100 pt-4 dark:border-navy-800 sm:grid-cols-2 lg:grid-cols-4"
        >
          <select
            name="categoryId"
            defaultValue={categoryId ?? ''}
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
            defaultValue={status ?? ''}
            aria-label="Status"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          >
            <option value="">All statuses</option>
            {TENDER_STATUSES.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>

          <input
            type="date"
            name="from"
            defaultValue={from ?? ''}
            aria-label="From date"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          />
          <input
            type="date"
            name="to"
            defaultValue={to ?? ''}
            aria-label="To date"
            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-navy-500 dark:text-white"
          />

          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 dark:bg-navy-700 dark:hover:bg-navy-600"
            >
              Apply custom range
            </button>
            <Link
              href="/staff/tenders/report"
              className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-charcoal-muted transition-colors hover:bg-navy-50 dark:text-navy-300 dark:hover:bg-navy-800"
            >
              Reset
            </Link>
          </div>
        </form>
      </div>

      {/* Document — the report itself */}
      <section className="overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-soft print:rounded-none print:border-0 print:shadow-none dark:border-navy-800 dark:bg-navy-900">
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-4 text-center">
          <h2 className="text-sm font-black uppercase tracking-[0.18em] text-white sm:text-base">
            {docTitle}
          </h2>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-1 border-b border-navy-100 dark:border-navy-800 sm:grid-cols-2 lg:grid-cols-4">
          <InfoCell label="Company Name" value={COMPANY_NAME} />
          <InfoCell label="Reporting Week" value={reportingRange} />
          <InfoCell label="Prepared By" value={report.preparedBy || '—'} />
          <InfoCell label="Report Date" value={reportDate} />
        </div>

        <div className="px-6 pt-5 text-center">
          <h3 className="inline-block border-b-2 border-indigo-600 pb-1 text-sm font-black uppercase tracking-[0.2em] text-navy-800 dark:text-navy-100">
            Tender Applications
          </h3>
        </div>

        {report.rows.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-charcoal-muted dark:text-navy-300">
            No tenders were recorded in this period.
          </div>
        ) : (
          <div className="overflow-x-auto p-4 sm:p-6">
            <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white">
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-center font-bold uppercase tracking-wide">
                    S/N
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Tender No. / Reference
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Procuring Entity
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Tender Description
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Source / Portal
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Deadline
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Submission Date
                  </th>
                  <th className="border border-indigo-500/40 px-2.5 py-2.5 text-left font-bold uppercase tracking-wide">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row, index) => (
                  <tr key={row.id} className="even:bg-navy-50/50 dark:even:bg-navy-800/30">
                    <td className="border border-navy-100 px-2.5 py-2.5 text-center font-semibold text-navy-700 dark:border-navy-800 dark:text-navy-200">
                      {index + 1}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 font-medium text-navy-900 dark:border-navy-800 dark:text-white">
                      {row.referenceNo || '—'}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 text-charcoal-light dark:border-navy-800 dark:text-navy-200">
                      {row.entity}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 text-charcoal-light dark:border-navy-800 dark:text-navy-200">
                      {row.title}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 text-charcoal-light dark:border-navy-800 dark:text-navy-200">
                      {row.source || '—'}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 text-charcoal-light dark:border-navy-800 dark:text-navy-200">
                      {fmtDate(row.deadline)}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 text-charcoal-light dark:border-navy-800 dark:text-navy-200">
                      {fmtDate(row.submittedDate)}
                    </td>
                    <td className="border border-navy-100 px-2.5 py-2.5 dark:border-navy-800">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                          STATUS_STYLES[row.status] ?? STATUS_STYLES.SUBMITTED
                        }`}
                      >
                        {tenderStatusLabel(row.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Analytics — screen only, keeps the printed report clean */}
      <div className="space-y-6 print:hidden">
        <h2 className="text-sm font-bold uppercase tracking-wide text-navy-500 dark:text-navy-300">
          Summary &amp; analytics
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-charcoal-muted dark:text-navy-300">
                  {card.label}
                </span>
                <card.icon className="h-5 w-5 text-navy-400" />
              </div>
              <p className={`mt-2 truncate text-2xl font-black ${card.tone}`}>{card.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Submitted', value: totals.submitted },
            { label: 'Shortlisted', value: totals.shortlisted },
            { label: 'Won', value: totals.won },
            { label: 'Lost', value: totals.lost },
            { label: 'Cancelled', value: totals.cancelled },
            { label: 'Won value', value: totals.wonValue.toLocaleString() },
          ].map((item) => (
            <div key={item.label} className="glass rounded-xl px-4 py-3">
              <p className="text-xs font-medium text-charcoal-muted dark:text-navy-300">
                {item.label}
              </p>
              <p className="mt-1 text-lg font-bold text-navy-900 dark:text-white">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <GroupTable title="By category" groups={report.byCategory} />
          <GroupTable title="By entity" groups={report.byEntity} />
        </div>

        {report.rows.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-charcoal-muted dark:text-navy-300">
            <FileWarning className="h-4 w-4" />
            Try widening the period or clearing the filters.
          </div>
        )}
      </div>
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex border-b border-navy-100 dark:border-navy-800 lg:border-b-0 lg:border-r lg:last:border-r-0">
      <span className="flex w-32 shrink-0 items-center bg-navy-50 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-navy-500 dark:bg-navy-800/60 dark:text-navy-300">
        {label}
      </span>
      <span className="flex flex-1 items-center px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-navy-900 dark:text-white">
        {value}
      </span>
    </div>
  );
}

function GroupTable({
  title,
  groups,
}: {
  title: string;
  groups: { key: string; label: string; count: number; value: number; won: number }[];
}) {
  return (
    <div className="glass overflow-hidden rounded-2xl">
      <div className="border-b border-navy-100 px-6 py-4 dark:border-navy-800">
        <h2 className="text-sm font-bold uppercase tracking-wide text-navy-500 dark:text-navy-300">
          {title}
        </h2>
      </div>
      {groups.length === 0 ? (
        <div className="px-6 py-8 text-center text-sm text-charcoal-muted dark:text-navy-300">
          Nothing to show.
        </div>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-navy-50/60 text-xs uppercase tracking-wide text-charcoal-muted dark:bg-navy-800/60 dark:text-navy-300">
            <tr>
              <th className="px-6 py-3 font-semibold">Name</th>
              <th className="px-6 py-3 text-right font-semibold">Tenders</th>
              <th className="px-6 py-3 text-right font-semibold">Won</th>
              <th className="px-6 py-3 text-right font-semibold">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100 dark:divide-navy-800">
            {groups.map((group) => (
              <tr key={group.key}>
                <td className="px-6 py-3 font-medium text-navy-900 dark:text-white">
                  {group.label}
                </td>
                <td className="px-6 py-3 text-right text-charcoal-light dark:text-navy-200">
                  {group.count}
                </td>
                <td className="px-6 py-3 text-right text-charcoal-light dark:text-navy-200">
                  {group.won}
                </td>
                <td className="px-6 py-3 text-right font-medium text-navy-900 dark:text-white">
                  {group.value.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
