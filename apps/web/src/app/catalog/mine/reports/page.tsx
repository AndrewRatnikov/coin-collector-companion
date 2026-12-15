'use client';

import Link from 'next/link';
import { getCoinName } from '@coin-collector/shared';
import type { MyDataReport } from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { MySubmissionsTabs } from '@/components/layout/my-submissions-tabs';
import { ReportStatusPill } from '@/components/reports/report-status-pill';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { fill } from '@/lib/fill-template';
import { REPORT_CATEGORY_LONG_LABEL_KEYS, formatReportDate, formatSuggestedValue } from '@/lib/data-reports';
import { useMyDataReports } from '@/lib/hooks/use-data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';

function ReportItem({ report }: { report: MyDataReport }) {
  const { t, locale } = useTranslation();
  const name = getCoinName(report.coin);
  const category = t(REPORT_CATEGORY_LONG_LABEL_KEYS[report.category]);
  const date = formatReportDate(report.createdAt, locale);
  const line =
    report.suggestedValue !== null
      ? fill(t('myReports.lineSuggested'), {
          category,
          value: formatSuggestedValue(report.category, report.suggestedValue, t, locale),
          date,
        })
      : fill(t('myReports.line'), { category, date });

  return (
    <li data-testid="my-reports-item" className="flex flex-col gap-2 border-b border-[var(--color-divider)] px-1 py-4">
      <div className="flex items-start justify-between gap-4">
        <Link
          href={`/catalog/${report.coinId}`}
          data-testid="my-reports-item-link"
          className="flex min-w-0 flex-col text-sm text-[var(--color-text)] transition-colors hover:text-[var(--color-accent)]"
        >
          {name.eyebrow !== '' && (
            <span data-testid="my-reports-item-eyebrow" className="text-[11px] font-medium text-neutral-700">
              {name.eyebrow}
            </span>
          )}
          <span data-testid="my-reports-item-title">{name.title}</span>
        </Link>
        <ReportStatusPill status={report.status} />
      </div>
      <p data-testid="my-reports-item-line" className="text-[13px] text-neutral-800 [overflow-wrap:anywhere]">
        {line}
      </p>
      {report.reply && (
        <p
          data-testid="my-reports-item-reply"
          className="whitespace-pre-line border-l-2 border-neutral-300 pl-3 text-[13px] text-neutral-800 [overflow-wrap:anywhere]"
        >
          {`${t('myReports.editor')} ${report.reply}`}
        </p>
      )}
    </li>
  );
}

function MyReportsList() {
  const { t } = useTranslation();
  const { data, isLoading, isError } = useMyDataReports();

  return (
    <main
      data-testid="my-reports-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10 text-[var(--color-text)]"
    >
      <h1 className="text-[28px] font-normal [font-family:var(--font-heading)]">{t('mySubmissions.title')}</h1>
      <MySubmissionsTabs active="reports" />

      {isLoading && (
        <div data-testid="my-reports-loading">
          <ListSkeleton />
        </div>
      )}

      {isError && (
        <p data-testid="my-reports-error" className="text-sm text-[color:var(--color-accent-800)]">
          {t('myReports.errorLoading')}
        </p>
      )}

      {data &&
        (data.length === 0 ? (
          <p data-testid="my-reports-empty" className="text-sm text-[var(--color-neutral-600)]">
            {t('myReports.empty')}
          </p>
        ) : (
          <ul data-testid="my-reports-list" className="flex flex-col border-t border-[var(--color-divider)]">
            {data.map((report) => (
              <ReportItem key={report.id} report={report} />
            ))}
          </ul>
        ))}
    </main>
  );
}

export default function MyReportsPage() {
  return (
    <RequireAuth>
      <MyReportsList />
    </RequireAuth>
  );
}
