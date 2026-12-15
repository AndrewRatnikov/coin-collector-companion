'use client';

import { useState } from 'react';
import { parseDataReportShownValue } from '@coin-collector/shared';
import type { AdminDataReport, DataReportStatus } from '@coin-collector/shared';
import { ReportSourceLink } from '@/components/reports/report-source-link';
import { ReportStatusPill } from '@/components/reports/report-status-pill';
import { ApiError } from '@/lib/api-client';
import {
  REPORT_CATEGORY_LONG_LABEL_KEYS,
  formatReportDate,
  formatReportValue,
  formatSuggestedValue,
} from '@/lib/data-reports';
import { useResolveDataReport } from '@/lib/hooks/use-data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

type Decision = Exclude<DataReportStatus, 'open'>;

const DECISIONS: Array<{ status: Decision; testId: string; labelKey: MessageKey; confirmKey: MessageKey }> = [
  { status: 'fixed', testId: 'admin-report-mark-fixed', labelKey: 'adminReports.markFixed', confirmKey: 'adminReports.confirmFixed' },
  {
    status: 'wont_fix',
    testId: 'admin-report-mark-wont-fix',
    labelKey: 'adminReports.markWontFix',
    confirmKey: 'adminReports.confirmWontFix',
  },
  {
    status: 'duplicate',
    testId: 'admin-report-mark-duplicate',
    labelKey: 'adminReports.markDuplicate',
    confirmKey: 'adminReports.confirmDuplicate',
  },
];

const SECONDARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-4 text-sm font-medium text-text hover:border-accent-400 disabled:opacity-60';
const PRIMARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-4 text-sm font-medium text-on-accent hover:bg-accent-800 disabled:opacity-60';

export interface AdminReportRowProps {
  report: AdminDataReport;
  onResolved: (status: DataReportStatus) => void;
}

// One report in the admin queue: what was reported, by whom, and the decision buttons (or Reopen).
export function AdminReportRow({ report, onResolved }: AdminReportRowProps) {
  const { t, locale } = useTranslation();
  const resolve = useResolveDataReport();
  const busy = resolve.isPending;
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reply, setReply] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shown = parseDataReportShownValue(report.category, report.shownValue);
  const suggested =
    report.suggestedValue !== null ? formatSuggestedValue(report.category, report.suggestedValue, t, locale) : null;

  function messageFor(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 400) return error.details.join(', ');
      if (error.status === 409) return t('admin.errorConflict');
      if (error.status === 403) return t('admin.forbidden');
    }
    return t('common.somethingWentWrong');
  }

  async function submit(status: DataReportStatus, body: { status: DataReportStatus; reply?: string }) {
    setErrorMessage(null);
    try {
      await resolve.mutateAsync({ id: report.id, body });
    } catch (error) {
      setErrorMessage(messageFor(error));
      return;
    }
    setDecision(null);
    setReply('');
    onResolved(status);
  }

  function chooseDecision(next: Decision) {
    setDecision(next);
    setErrorMessage(null);
  }

  const chosen = DECISIONS.find((d) => d.status === decision);

  return (
    <li
      data-testid="admin-report-row"
      data-report-id={report.id}
      data-status={report.status}
      className="flex flex-col gap-2 py-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-col gap-1">
          <span
            data-testid="admin-report-category"
            className="w-fit rounded-[2px] bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-800"
          >
            {t(REPORT_CATEGORY_LONG_LABEL_KEYS[report.category])}
          </span>
          {(shown !== null || suggested !== null) && (
            <p data-testid="admin-report-values" className="font-mono text-[13px] text-text [overflow-wrap:anywhere]">
              {shown !== null && formatReportValue(shown, t, locale)}
              {shown !== null && suggested !== null && ' → '}
              {suggested !== null && <strong className="font-semibold">{suggested}</strong>}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end text-[12px] text-neutral-700">
          <span data-testid="admin-report-email" className="[overflow-wrap:anywhere]">
            {report.reporterEmail}
          </span>
          <span data-testid="admin-report-date">{formatReportDate(report.createdAt, locale)}</span>
        </div>
      </div>

      {report.note && (
        <p data-testid="admin-report-note" className="whitespace-pre-line text-[14px] text-text [overflow-wrap:anywhere]">
          {report.note}
        </p>
      )}
      {report.sourceUrl && <ReportSourceLink url={report.sourceUrl} />}

      {report.status === 'open' ? (
        <div className="flex flex-wrap gap-2">
          {DECISIONS.map((d) => (
            <button
              key={d.status}
              type="button"
              data-testid={d.testId}
              disabled={busy}
              onClick={() => chooseDecision(d.status)}
              className={SECONDARY_BUTTON}
            >
              {t(d.labelKey)}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <ReportStatusPill status={report.status} />
          {report.reply && (
            <p
              data-testid="admin-report-reply"
              className="whitespace-pre-line text-[13px] text-neutral-800 [overflow-wrap:anywhere]"
            >
              {report.reply}
            </p>
          )}
          <button
            type="button"
            data-testid="admin-report-reopen"
            disabled={busy}
            onClick={() => void submit('open', { status: 'open' })}
            className={`${SECONDARY_BUTTON} w-fit`}
          >
            {t('adminReports.reopen')}
          </button>
        </div>
      )}

      {report.status === 'open' && chosen && (
        <div
          data-testid="admin-report-reply-form"
          className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-neutral-100 p-3"
        >
          <label htmlFor={`admin-report-reply-${report.id}`} className="text-[13px] font-medium text-neutral-800">
            {t('adminReports.replyLabel')}
          </label>
          <textarea
            id={`admin-report-reply-${report.id}`}
            data-testid="admin-report-reply-input"
            rows={3}
            value={reply}
            disabled={busy}
            onChange={(event) => setReply(event.target.value)}
            className="w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 py-2 text-[14px] text-text disabled:opacity-60"
          />
          {chosen.status === 'fixed' && (
            <p data-testid="admin-report-reply-hint" className="text-[12px] text-neutral-700">
              {t('adminReports.fixedHint')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="admin-report-reply-confirm"
              disabled={busy}
              onClick={() => void submit(chosen.status, { status: chosen.status, reply })}
              className={PRIMARY_BUTTON}
            >
              {t(chosen.confirmKey)}
            </button>
            <button
              type="button"
              data-testid="admin-report-reply-cancel"
              disabled={busy}
              onClick={() => {
                setDecision(null);
                setErrorMessage(null);
              }}
              className={SECONDARY_BUTTON}
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {errorMessage !== null && (
        <p data-testid="admin-report-error" role="alert" className="text-[13px] text-danger">
          {errorMessage}
        </p>
      )}
    </li>
  );
}
