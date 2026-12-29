import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import AccessRestricted from '@/components/AccessRestricted';
import TenderForm from '@/components/TenderForm';
import { canManageTenders, canViewAllTenders, getTender, getTenderUser } from '@/lib/tenders';

export const dynamic = 'force-dynamic';

export default async function EditTenderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return <AccessRestricted message="You do not have access to the Tenders section." />;
  }

  const { id } = await params;
  const tender = await getTender(id);
  if (!tender) notFound();

  // Staff can only edit their own tenders; ADMIN can edit anyone's.
  if (!canViewAllTenders(user) && tender.createdById !== user?.id) {
    return <AccessRestricted message="You can only edit the tenders you logged." />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/staff/tenders"
        className="inline-flex items-center gap-2 text-sm font-semibold text-charcoal-muted transition-colors hover:text-blue-600 dark:text-navy-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to tenders
      </Link>

      <div>
        <h1 className="text-3xl font-black tracking-tight text-navy-900 dark:text-white">
          Edit tender
        </h1>
        <p className="mt-2 text-sm font-medium text-charcoal-muted dark:text-navy-300">
          Update the details or record the outcome of this tender.
        </p>
      </div>

      <TenderForm tender={tender} />
    </div>
  );
}
