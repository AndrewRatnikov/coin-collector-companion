'use client';

import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

type MySubmissionsTab = 'coins' | 'reports';

const TABS: Array<{ id: MySubmissionsTab; href: string; testId: string; labelKey: MessageKey }> = [
  { id: 'coins', href: '/catalog/mine', testId: 'my-submissions-tab-coins', labelKey: 'myReports.tabCoins' },
  { id: 'reports', href: '/catalog/mine/reports', testId: 'my-submissions-tab-reports', labelKey: 'myReports.tabReports' },
];

// My submissions › Coins / Reports, styled like SettingsTabs. The page passes the active tab
// (no usePathname), so page tests that mock next/navigation keep working.
export function MySubmissionsTabs({ active }: { active: MySubmissionsTab }) {
  const { t } = useTranslation();

  return (
    <div data-testid="my-submissions-tabs" className="flex gap-6 border-b border-[color:var(--color-divider)]">
      {TABS.map((tab) => {
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            data-testid={tab.testId}
            aria-current={isActive ? 'page' : undefined}
            className={
              isActive
                ? 'border-b-2 border-[color:var(--color-accent)] pb-3 text-[15px] font-medium text-[color:var(--color-text)]'
                : 'border-b-2 border-transparent pb-3 text-[15px] text-[color:var(--color-neutral-600)] transition-colors hover:text-[color:var(--color-text)]'
            }
          >
            {t(tab.labelKey)}
          </Link>
        );
      })}
    </div>
  );
}
