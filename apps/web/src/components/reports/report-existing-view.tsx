'use client';

import type { MyDataReport } from '@coin-collector/shared';
import { ReportStatusPill } from '@/components/reports/report-status-pill';
import { fill } from '@/lib/fill-template';
import { REPORT_CATEGORY_LONG_LABEL_KEYS, formatReportDate, formatSuggestedValue } from '@/lib/data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface ReportExistingViewProps {
  report: MyDataReport;
  canReportAnother: boolean;
  onReportAnother: () => void;
}

// The user already has an open report on this coin: show the newest one instead of the form.
export function ReportExistingView({ report, canReportAnother, onReportAnother }: ReportExistingViewProps) {
  const { t, locale } = useTranslation();

  return (
    <div data-testid="report-existing" className="flex flex-col gap-4">
      <p data-testid="report-existing-body" className="text-[14px] text-neutral-800">
        {t('report.existingBody')}
      </p>
      <div className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-neutral-300 bg-card px-[14px] py-[12px]">
        <div className="flex items-start justify-between gap-3">
          <p data-testid="report-existing-category" className="text-[14px] font-medium text-text">
            {t(REPORT_CATEGORY_LONG_LABEL_KEYS[report.category])}
          </p>
          <ReportStatusPill status={report.status} />
        </div>
        {report.suggestedValue !== null && (
          <p data-testid="report-existing-suggested" className="text-[13px] text-neutral-800 [overflow-wrap:anywhere]">
            {fill(t('report.youSuggested'), {
              value: formatSuggestedValue(report.category, report.suggestedValue, t, locale),
            })}
          </p>
        )}
        <p data-testid="report-existing-sent-on" className="text-[12px] text-neutral-700">
          {fill(t('report.sentOn'), { date: formatReportDate(report.createdAt, locale) })}
        </p>
      </div>
      {canReportAnother && (
        <button
          type="button"
          data-testid="report-existing-another"
          onClick={onReportAnother}
          className="inline-flex min-h-11 w-fit items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-5 text-sm font-medium text-text hover:border-accent-400"
        >
          {t('report.another')}
        </button>
      )}
    </div>
  );
}
