'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DATA_REPORT_CATEGORIES } from '@coin-collector/shared';
import type {
  AdminDataReportsResponse,
  DataReportCategoryFilter,
  DataReportStatus,
  DataReportStatusFilter,
} from '@coin-collector/shared';
import { AdminReportCoinCard } from '@/components/admin/admin-report-coin-card';
import { AdminReportStatusFilter } from '@/components/admin/admin-report-status-filter';
import { AdminTabs } from '@/components/admin/admin-tabs';
import { RequireAuth } from '@/components/auth/require-auth';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { ApiError } from '@/lib/api-client';
import {
  REPORT_CATEGORY_LONG_LABEL_KEYS,
  adminReportsHref,
  categoryFilterFromParam,
  statusFilterFromParam,
} from '@/lib/data-reports';
import { fill } from '@/lib/fill-template';
import { useAdminDataReports } from '@/lib/hooks/use-data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

const LIVE_KEYS: Record<DataReportStatus, MessageKey> = {
  fixed: 'adminReports.liveFixed',
  wont_fix: 'adminReports.liveWontFix',
  duplicate: 'adminReports.liveDuplicate',
  open: 'adminReports.liveReopened',
};

function AdminReportsList() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = statusFilterFromParam(searchParams.get('status'));
  const category = categoryFilterFromParam(searchParams.get('category'));
  const { data, isLoading, error } = useAdminDataReports(status, category);
  const [liveMessage, setLiveMessage] = useState('');
  // A logged-in non-admin gets a 403 from the API: only the permission text, no filters.
  const isForbidden = error instanceof ApiError && error.status === 403;

  function changeFilters(nextStatus: DataReportStatusFilter, nextCategory: DataReportCategoryFilter) {
    router.replace(adminReportsHref(nextStatus, nextCategory));
  }

  function summaryOf(response: AdminDataReportsResponse): string {
    const nf = new Intl.NumberFormat(locale);
    const coins = response.groups.length;
    const reports = response.groups.reduce((sum, group) => sum + group.reports.length, 0);
    const base =
      coins === 1 && reports === 1
        ? t('adminReports.summaryOne')
        : coins === 1
          ? fill(t('adminReports.summaryOneCoin'), { reports: nf.format(reports) })
          : fill(t('adminReports.summary'), { coins: nf.format(coins), reports: nf.format(reports) });
    return response.truncated ? `${base} ${t('adminReports.truncated')}` : base;
  }

  return (
    <main
      data-testid="admin-reports-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10 text-[var(--color-text)]"
    >
      <h1 className="text-[28px] font-normal [font-family:var(--font-heading)]">{t('adminReports.title')}</h1>
      <AdminTabs active="reports" openCount={data?.openCount} />

      {isForbidden ? (
        <p data-testid="admin-reports-forbidden" className="text-sm text-[color:var(--color-accent-800)]">
          {t('admin.forbidden')}
        </p>
      ) : (
        <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:items-end min-[900px]:justify-between">
          <AdminReportStatusFilter value={status} onChange={(next) => changeFilters(next, category)} />
          <div className="flex flex-col gap-1 min-[900px]:w-[260px]">
            <label htmlFor="admin-report-category" className="text-[13px] font-medium text-neutral-800">
              {t('adminReports.category')}
            </label>
            <select
              id="admin-report-category"
              data-testid="admin-report-category-select"
              value={category}
              onChange={(event) => changeFilters(status, categoryFilterFromParam(event.target.value))}
              className="min-h-11 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-[14px] text-text"
            >
              <option value="all">{t('adminReports.allCategories')}</option>
              {DATA_REPORT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(REPORT_CATEGORY_LONG_LABEL_KEYS[c])}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {isLoading && (
        <div data-testid="admin-reports-loading">
          <ListSkeleton />
        </div>
      )}

      {error && !isForbidden && (
        <p data-testid="admin-reports-error" className="text-sm text-[color:var(--color-accent-800)]">
          {t('admin.errorLoading')}
        </p>
      )}

      {data &&
        !error &&
        (data.groups.length === 0 ? (
          <div
            data-testid="admin-reports-empty"
            className="flex flex-col gap-1 rounded-[var(--radius-lg)] border border-dashed border-neutral-500 px-5 py-6"
          >
            {status === 'open' && category === 'all' ? (
              <>
                <p data-testid="admin-reports-empty-title" className="text-[15px] font-medium text-text">
                  {t('adminReports.emptyOpenTitle')}
                </p>
                <p data-testid="admin-reports-empty-body" className="text-sm text-neutral-700">
                  {t('adminReports.emptyOpenBody')}
                </p>
              </>
            ) : (
              <p data-testid="admin-reports-empty-body" className="text-sm text-neutral-700">
                {t('adminReports.emptyFiltered')}
              </p>
            )}
          </div>
        ) : (
          <>
            <p
              data-testid="admin-reports-notice"
              className="rounded-[var(--radius-md)] bg-surface px-4 py-3 text-[13px] text-neutral-800"
            >
              {t('adminReports.notice')}
            </p>
            <p data-testid="admin-reports-summary" className="text-[13px] text-neutral-700">
              {summaryOf(data)}
            </p>
            <ul data-testid="admin-reports-list" className="flex flex-col gap-4">
              {data.groups.map((group) => (
                <AdminReportCoinCard
                  key={group.coin.id}
                  group={group}
                  statusFilter={status}
                  onResolved={(resolved) => setLiveMessage(t(LIVE_KEYS[resolved]))}
                />
              ))}
            </ul>
          </>
        ))}

      <p data-testid="admin-reports-live" role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>
    </main>
  );
}

export default function AdminReportsPage() {
  return (
    <RequireAuth>
      {/* useSearchParams needs a Suspense boundary for next build. */}
      <Suspense fallback={null}>
        <AdminReportsList />
      </Suspense>
    </RequireAuth>
  );
}
