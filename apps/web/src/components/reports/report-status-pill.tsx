'use client';

import type { DataReportStatus } from '@coin-collector/shared';
import { REPORT_STATUS_LABEL_KEYS } from '@/lib/data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';

// A report's status, in the same pill style as My submissions' status badge.
export function ReportStatusPill({ status }: { status: DataReportStatus }) {
  const { t } = useTranslation();
  return (
    <span
      data-testid="report-status-pill"
      data-status={status}
      className="inline-block w-fit shrink-0 whitespace-nowrap rounded-[2px] bg-[color:var(--color-accent-100)] px-2 py-1 text-xs font-medium text-[color:var(--color-accent-800)]"
    >
      {t(REPORT_STATUS_LABEL_KEYS[status])}
    </span>
  );
}
