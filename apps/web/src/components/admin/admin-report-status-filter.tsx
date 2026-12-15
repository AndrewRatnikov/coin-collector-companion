'use client';

import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { DATA_REPORT_STATUS_FILTERS, type DataReportStatusFilter } from '@coin-collector/shared';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

const STATUS_LABEL: Record<DataReportStatusFilter, MessageKey> = {
  open: 'report.status.open',
  fixed: 'report.status.fixed',
  wont_fix: 'report.status.wont_fix',
  duplicate: 'report.status.duplicate',
  all: 'adminReports.filterAll',
};

/** Open / Fixed / Won't fix / Duplicate / All as a radio group of chips: roving tabindex, arrows move and select. */
export function AdminReportStatusFilter({
  value,
  onChange,
}: {
  value: DataReportStatusFilter;
  onChange: (status: DataReportStatusFilter) => void;
}) {
  const { t } = useTranslation();
  const buttons = useRef<Partial<Record<DataReportStatusFilter, HTMLButtonElement | null>>>({});

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, status: DataReportStatusFilter) {
    const index = DATA_REPORT_STATUS_FILTERS.indexOf(status);
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    const step = forward ? 1 : -1;
    event.preventDefault();
    const next =
      DATA_REPORT_STATUS_FILTERS[(index + step + DATA_REPORT_STATUS_FILTERS.length) % DATA_REPORT_STATUS_FILTERS.length];
    buttons.current[next]?.focus();
    onChange(next);
  }

  return (
    <div
      role="radiogroup"
      aria-label={t('adminReports.status')}
      data-testid="admin-report-status-filter"
      className="flex min-w-0 items-center gap-2 overflow-x-auto"
    >
      {DATA_REPORT_STATUS_FILTERS.map((status) => {
        const checked = status === value;
        return (
          <button
            key={status}
            ref={(element) => {
              buttons.current[status] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-testid={`admin-report-status-${status}`}
            onClick={() => onChange(status)}
            onKeyDown={(event) => handleKeyDown(event, status)}
            className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-[14px] text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              checked
                ? 'border-accent-700 bg-accent-700 text-on-accent'
                : 'border-neutral-400 bg-card text-text hover:border-accent'
            }`}
          >
            {t(STATUS_LABEL[status])}
          </button>
        );
      })}
    </div>
  );
}
