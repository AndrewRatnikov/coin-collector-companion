'use client';

import { getCoinName } from '@coin-collector/shared';
import type { AdminDataReportGroup, DataReportStatus, DataReportStatusFilter } from '@coin-collector/shared';
import { AdminReportRow } from '@/components/admin/admin-report-row';
import { fill } from '@/lib/fill-template';
import { formatAdminCoinValues } from '@/lib/data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface AdminReportCoinCardProps {
  group: AdminDataReportGroup;
  statusFilter: DataReportStatusFilter;
  onResolved: (status: DataReportStatus) => void;
}

// One coin in the admin Reports queue: its name, where it came from, its current values (R23),
// and its reports.
export function AdminReportCoinCard({ group, statusFilter, onResolved }: AdminReportCoinCardProps) {
  const { t, locale } = useTranslation();
  const { coin, reports } = group;
  const name = getCoinName(coin);
  const n = reports.length;
  const nf = new Intl.NumberFormat(locale);
  const count =
    statusFilter === 'open'
      ? fill(t('adminReports.countOpen'), { n: nf.format(n) })
      : n === 1
        ? t('adminReports.countOne')
        : fill(t('adminReports.countOther'), { n: nf.format(n) });

  return (
    <li
      data-testid="admin-report-coin"
      data-coin-id={coin.id}
      className="flex flex-col gap-3 rounded-[7px] border border-neutral-300 bg-card px-4 py-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col">
          {name.eyebrow !== '' && (
            <span data-testid="admin-report-coin-eyebrow" className="text-[11px] font-medium text-neutral-700">
              {name.eyebrow}
            </span>
          )}
          <span data-testid="admin-report-coin-title" className="text-[16px] font-semibold text-text">
            {name.title}
          </span>
          <span data-testid="admin-report-coin-subtitle" className="text-xs text-neutral-700">
            {name.subtitle}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="admin-report-coin-count"
            className="rounded-[2px] bg-[color:var(--color-accent-100)] px-2 py-1 text-xs font-medium text-[color:var(--color-accent-800)]"
          >
            {count}
          </span>
          <span
            data-testid="admin-report-coin-source"
            className="rounded-[2px] bg-neutral-200 px-2 py-1 text-xs font-medium text-neutral-800"
          >
            {t(coin.userSubmitted ? 'adminReports.userSubmitted' : 'adminReports.fromFixtures')}
          </span>
          <a
            data-testid="admin-report-coin-open-link"
            href={`/catalog/${coin.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-[13px] text-accent-700 underline underline-offset-2 hover:text-accent"
          >
            {`${t('adminReports.openCoin')} ↗`}
          </a>
        </div>
      </div>
      <p data-testid="admin-report-coin-values" className="font-mono text-xs text-neutral-800 [overflow-wrap:anywhere]">
        {formatAdminCoinValues(coin, t, locale)}
      </p>
      {coin.userSubmitted && (
        <p data-testid="admin-report-coin-user-note" className="text-[12px] text-[color:var(--color-accent-800)]">
          {t('adminReports.userSubmittedNote')}
        </p>
      )}
      <ul data-testid="admin-report-rows" className="flex flex-col divide-y divide-neutral-200 border-t border-neutral-200">
        {reports.map((report) => (
          <AdminReportRow key={report.id} report={report} onResolved={onResolved} />
        ))}
      </ul>
    </li>
  );
}
