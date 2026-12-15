'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import type { MyDataReport } from '@coin-collector/shared';
import { ReportStatusPill } from '@/components/reports/report-status-pill';
import { CheckIcon } from '@/components/ui/icons';
import { fill } from '@/lib/fill-template';
import { REPORT_CATEGORY_LONG_LABEL_KEYS, formatSuggestedValue } from '@/lib/data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface ReportSentViewProps {
  report: MyDataReport;
  onDone: () => void;
}

const SECONDARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-5 text-sm font-medium text-text hover:border-accent-400';
const PRIMARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-5 text-sm font-medium text-on-accent hover:bg-accent-800';

// After a 201: thanks, what was sent, and where to follow it. Focus moves to the heading.
export function ReportSentView({ report, onDone }: ReportSentViewProps) {
  const { t, locale } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div data-testid="report-sent" className="flex flex-col gap-4">
      <span className="inline-flex size-10 items-center justify-center rounded-full bg-[color:var(--color-accent-100)] text-[color:var(--color-accent-800)]">
        <CheckIcon />
      </span>
      <h2
        ref={headingRef}
        tabIndex={-1}
        data-testid="report-sent-heading"
        className="font-[family-name:var(--font-heading)] text-xl font-semibold text-text focus:outline-none"
      >
        {t('report.sentTitle')}
      </h2>
      <p data-testid="report-sent-body" className="text-[14px] text-neutral-800">
        {t('report.sentBody')}
      </p>
      <div
        data-testid="report-sent-summary"
        className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-neutral-300 bg-card px-[14px] py-[12px]"
      >
        <div className="flex items-start justify-between gap-3">
          <p data-testid="report-sent-category" className="text-[14px] font-medium text-text">
            {t(REPORT_CATEGORY_LONG_LABEL_KEYS[report.category])}
          </p>
          <ReportStatusPill status={report.status} />
        </div>
        {report.suggestedValue !== null && (
          <p data-testid="report-sent-suggested" className="text-[13px] text-neutral-800 [overflow-wrap:anywhere]">
            {fill(t('report.youSuggested'), {
              value: formatSuggestedValue(report.category, report.suggestedValue, t, locale),
            })}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" data-testid="report-sent-done" onClick={onDone} className={PRIMARY_BUTTON}>
          {t('report.done')}
        </button>
        <Link href="/catalog/mine/reports" data-testid="report-sent-see-reports" className={SECONDARY_BUTTON}>
          {t('report.seeReports')}
        </Link>
      </div>
    </div>
  );
}
