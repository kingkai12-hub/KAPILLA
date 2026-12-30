import Link from 'next/link';
import { ArrowLeft, FileBarChart } from 'lucide-react';
import AccessRestricted from '@/components/AccessRestricted';
import TenderReportPicker from '@/components/TenderReportPicker';
import {
  getTenderUser,
  canManageTenders,
  canViewAllTenders,
  listTenderOwners,
} from '@/lib/tenders';

export const dynamic = 'force-dynamic';

export default async function TenderReportPage() {
  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return <AccessRestricted message="You do not have access to the Tenders section." />;
  }

  const showAll = canViewAllTenders(user);
  const owners = showAll ? await listTenderOwners() : [];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/staff/tenders"
        className="inline-flex items-center gap-2 text-sm font-semibold text-charcoal-muted transition-colors hover:text-blue-600 dark:text-navy-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to tenders
      </Link>

      <div className="text-center">
        <h1 className="flex items-center justify-center gap-3 text-2xl font-black tracking-tight text-navy-900 dark:text-white">
          <span className="rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 p-2.5 shadow-soft">
            <FileBarChart className="h-5 w-5 text-white" />
          </span>
          Generate Report
        </h1>
        <p className="mt-2 text-sm font-medium text-charcoal-muted dark:text-navy-300">
          Choose a report period to generate a PDF.
        </p>
      </div>

      <TenderReportPicker owners={owners} showAll={showAll} />
    </div>
  );
}
