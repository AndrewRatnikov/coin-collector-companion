'use client';

import Link from 'next/link';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

type AdminTab = 'submissions' | 'reports';

const TABS: Array<{ id: AdminTab; href: string; testId: string; labelKey: MessageKey }> = [
  { id: 'submissions', href: '/admin/submissions', testId: 'admin-tab-submissions', labelKey: 'adminReports.tabSubmissions' },
  { id: 'reports', href: '/admin/reports', testId: 'admin-tab-reports', labelKey: 'adminReports.tabReports' },
];

// Admin › Submissions / Reports, styled like SettingsTabs. The Reports tab carries the number of
// open reports when there are any.
export function AdminTabs({ active, openCount }: { active: AdminTab; openCount?: number }) {
  const { t, locale } = useTranslation();
  const showPill = typeof openCount === 'number' && openCount > 0;

  return (
    <div data-testid="admin-tabs" className="flex gap-6 border-b border-[color:var(--color-divider)]">
      {TABS.map((tab) => {
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            data-testid={tab.testId}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex items-center gap-2 ${
              isActive
                ? 'border-b-2 border-[color:var(--color-accent)] pb-3 text-[15px] font-medium text-[color:var(--color-text)]'
                : 'border-b-2 border-transparent pb-3 text-[15px] text-[color:var(--color-neutral-600)] transition-colors hover:text-[color:var(--color-text)]'
            }`}
          >
            {t(tab.labelKey)}
            {tab.id === 'reports' && showPill && (
              <span
                data-testid="admin-tab-reports-open-pill"
                className="rounded-full bg-[color:var(--color-accent-100)] px-2 py-0.5 text-xs font-medium text-[color:var(--color-accent-800)]"
              >
                {fill(t('adminReports.openPill'), { n: new Intl.NumberFormat(locale).format(openCount) })}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
