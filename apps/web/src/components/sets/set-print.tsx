'use client';

import { useEffect, useState } from 'react';
import { WantListTable } from '@/components/want-list/want-list-table';
import { track } from '@/lib/analytics';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { buildPrintGroups, type SetDetailCoin } from '@/lib/set-detail-album';

export interface SetPrintButtonProps {
  testId: string;
  label: string;
}

export interface SetPrintListProps {
  name: string;
  coins: readonly SetDetailCoin[];
}

const PRINT_BUTTON_CLASSES =
  'inline-flex h-9 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-300 bg-card px-3 text-[13px] font-medium text-text hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/** Opens the browser's print dialog for the set's print list; needs no account. */
export function SetPrintButton({ testId, label }: SetPrintButtonProps) {
  function handleClick() {
    window.print();
    track('want_list_exported', { format: 'print', scope: 'checklist' });
  }

  return (
    <button type="button" data-testid={testId} onClick={handleClick} className={PRINT_BUTTON_CLASSES}>
      {label}
    </button>
  );
}

/**
 * The print-only list of a checklist or a collector's set: its name and every coin by year, in the
 * want-list table's compact format. Rendered only after mount, so it adds nothing to the server
 * HTML; hidden on screen and shown alone in print (the global data-print-region rules).
 */
export function SetPrintList({ name, coins }: SetPrintListProps) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || coins.length === 0) return null;

  return (
    <div data-testid="set-print-list" data-print-region="" className="hidden print:block">
      <h2 data-testid="set-print-list-name" className="text-[22px] font-semibold text-text">
        {name}
      </h2>
      <WantListTable
        groups={buildPrintGroups(coins)}
        plainLabel={t('missingList.plain')}
        variant="missing"
        className="mt-4"
      />
    </div>
  );
}
