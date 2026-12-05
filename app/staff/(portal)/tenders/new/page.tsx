import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import AccessRestricted from '@/components/AccessRestricted';
import TenderForm from '@/components/TenderForm';
import { canManageTenders, getTenderUser, listCategories } from '@/lib/tenders';

export const dynamic = 'force-dynamic';

const CATEGORY_ADMIN_ROLES = ['ADMIN', 'MD', 'CEO'];

export default async function NewTenderPage() {
  const user = await getTenderUser();
  if (!canManageTenders(user)) {
    return <AccessRestricted message="You do not have access to the Tenders section." />;
  }

  const categories = await listCategories();
  const canCreateCategory = !!user && CATEGORY_ADMIN_ROLES.includes(user.role);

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
          Log a tender
        </h1>
        <p className="mt-2 text-sm font-medium text-charcoal-muted dark:text-navy-300">
          Record the tender KAPILLA applied for. You can update the outcome later.
        </p>
      </div>

      <TenderForm categories={categories} canCreateCategory={canCreateCategory} />
    </div>
  );
}
