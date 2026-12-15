'use client';

import Link from 'next/link';
import type { MyDataReport } from '@coin-collector/shared';
import { ReportStatusPill } from '@/components/reports/report-status-pill';
import { fill } from '@/lib/fill-template';
import { REPORT_CATEGORY_LONG_LABEL_KEYS, reportsForCoinCard } from '@/lib/data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface YourReportsCardProps {
  reports: MyDataReport[];
  /** The clock for the 30-day window; the real one by default. */
  now?: Date;
}

// "Your reports on this coin": open reports and those resolved in the last 30 days, newest first.
export function YourReportsCard({ reports, now }: YourReportsCardProps) {
  const { t } = useTranslation();
  const shown = reportsForCoinCard(reports, now ?? new Date());
  if (shown.length === 0) return null;

  return (
    <section
      data-testid="coin-detail-reports-card"
      aria-label={t('report.cardLabel')}
      className="rounded-[7px] border border-neutral-300 bg-card px-[14px] py-[12px]"
    >
      <ul className="divide-y divide-neutral-200">
        {shown.map((report) => (
          <li key={report.id} data-testid="coin-detail-reports-item" className="flex flex-col gap-1 py-2 first:pt-0">
            <div className="flex items-start justify-between gap-3">
              <p data-testid="coin-detail-reports-item-label" className="text-[14px] font-medium text-neutral-900">
                {fill(t('report.cardItem'), { category: t(REPORT_CATEGORY_LONG_LABEL_KEYS[report.category]) })}
              </p>
              <ReportStatusPill status={report.status} />
            </div>
            {report.reply && (
              <p
                data-testid="coin-detail-reports-reply"
                className="whitespace-pre-line text-[13px] text-neutral-800 [overflow-wrap:anywhere]"
              >
                {`“${report.reply}”`}
              </p>
            )}
            {report.status === 'fixed' && (
              <p data-testid="coin-detail-reports-fixed-hint" className="text-[12px] text-neutral-700">
                {t('report.cardFixedHint')}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Link
        href="/catalog/mine/reports"
        data-testid="coin-detail-reports-see-all"
        className="mt-2 inline-flex min-h-11 items-center text-[13px] text-accent-700 underline underline-offset-2 hover:text-accent"
      >
        {t('report.seeAll')}
      </Link>
    </section>
  );
}
