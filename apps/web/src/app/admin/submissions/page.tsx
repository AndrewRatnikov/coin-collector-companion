'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { AdminCoinSource, AdminImportGroup } from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { AdminImportGroups } from '@/components/admin/admin-import-groups';
import { AdminSourceFilter } from '@/components/admin/admin-source-filter';
import { AdminTabs } from '@/components/admin/admin-tabs';
import { SubmissionReviewItem } from '@/components/admin/submission-review-item';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { ApiError } from '@/lib/api-client';
import { fill } from '@/lib/fill-template';
import { usePendingSubmissions } from '@/lib/hooks/use-admin';
import { useAdminDataReportsOpenCount } from '@/lib/hooks/use-data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatImportCount } from '@/lib/import-own-coins';

const SUBMISSIONS_PATH = '/admin/submissions';

// The source lives in the URL (?source=import|all); anything else, or none, is Form.
function sourceFromParam(raw: string | null): AdminCoinSource {
  return raw === 'import' || raw === 'all' ? raw : 'form';
}

function AdminSubmissionsList() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const source = sourceFromParam(searchParams.get('source'));
  const [shown, setShown] = useState<AdminImportGroup | null>(null);
  const { data, isLoading, error } = usePendingSubmissions(source);
  const openCountQuery = useAdminDataReportsOpenCount();
  // A logged-in non-admin reaching this URL gets a 403 from the API: show a clear
  // "not authorized" state instead of a generic failure.
  const isForbidden = error instanceof ApiError && error.status === 403;

  function changeSource(next: AdminCoinSource) {
    setShown(null);
    router.replace(next === 'form' ? SUBMISSIONS_PATH : `${SUBMISSIONS_PATH}?source=${next}`);
  }

  // Show narrows the loaded list to the import coins of one group, whatever the source.
  const items =
    data && shown
      ? data.items.filter(
          (coin) =>
            coin.submissionSource === 'import' &&
            coin.country === shown.country &&
            coin.denomination === shown.denomination,
        )
      : (data?.items ?? []);

  return (
    <main
      data-testid="admin-submissions-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10 text-[var(--color-text)]"
    >
      <h1 className="text-[28px] font-normal [font-family:var(--font-heading)]">{t('admin.submissionsTitle')}</h1>
      <AdminTabs active="submissions" openCount={openCountQuery.data?.open} />

      {!isForbidden && <AdminSourceFilter value={source} onChange={changeSource} />}

      {!isForbidden && source !== 'form' && <AdminImportGroups shown={shown} onShow={setShown} />}

      {shown && data && !error && (
        <h2
          data-testid="admin-submissions-list-heading"
          className="text-[18px] font-normal [font-family:var(--font-heading)]"
        >
          {fill(t(items.length === 1 ? 'admin.groupPendingOne' : 'admin.groupPendingOther'), {
            group: `${shown.country} · ${shown.denomination}`,
            count: formatImportCount(items.length, locale),
          })}
        </h2>
      )}

      {isLoading && (
        <div data-testid="admin-submissions-loading">
          <ListSkeleton />
        </div>
      )}

      {isForbidden && (
        <p data-testid="admin-submissions-forbidden" className="text-sm text-[color:var(--color-accent-800)]">
          {t('admin.forbidden')}
        </p>
      )}

      {error && !isForbidden && (
        <p data-testid="admin-submissions-error" className="text-sm text-[color:var(--color-accent-800)]">
          {t('admin.errorLoading')}
        </p>
      )}

      {data &&
        !error &&
        (items.length === 0 ? (
          <p data-testid="admin-submissions-empty" className="text-sm text-[var(--color-neutral-600)]">
            {t('admin.emptyMessage')}
          </p>
        ) : (
          <ul data-testid="admin-submissions-list" className="flex flex-col border-t border-[var(--color-divider)]">
            {items.map((coin) => (
              <SubmissionReviewItem key={coin.id} coin={coin} />
            ))}
          </ul>
        ))}
    </main>
  );
}

export default function AdminSubmissionsPage() {
  return (
    <RequireAuth>
      {/* useSearchParams needs a Suspense boundary for next build. */}
      <Suspense fallback={null}>
        <AdminSubmissionsList />
      </Suspense>
    </RequireAuth>
  );
}
