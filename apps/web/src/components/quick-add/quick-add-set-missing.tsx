'use client';

import { useState, type ReactNode } from 'react';
import type { GapSlot, QuickAddCoin, UserSetListItem } from '@coin-collector/shared';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { fill } from '@/lib/fill-template';
import { hasNoCountedCoins, isCounted } from '@/lib/not-counted';
import { useSetGaps } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

export interface QuickAddSetMissingProps {
  set: UserSetListItem;
  onBack: () => void;
  /** One coin's result row, with the One coin tab's add, Undo and details handling. */
  renderRow: (coin: QuickAddCoin) => ReactNode;
  /** The tab's "Couldn't load this." line with its Try again button. */
  renderLoadFailed: (retry: () => void) => ReactNode;
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/**
 * A recent set's missing coins (R20). The unowned slots are taken once, in set order, when the
 * gaps first load, so a coin added here stays listed as "✓ Added"; the count uses the live gaps.
 * Coins the live gaps leave out of the set's numbers are not listed.
 */
export function QuickAddSetMissing({ set, onBack, renderRow, renderLoadFailed }: QuickAddSetMissingProps) {
  const { t, locale } = useTranslation();
  const gapsQuery = useSetGaps(set.id);
  const gaps = gapsQuery.data;
  const [snapshot, setSnapshot] = useState<GapSlot[] | null>(null);

  // Taken during render ("adjust state" pattern), so the first paint with data already has it.
  if (snapshot === null && gaps) {
    setSnapshot([...gaps.slots].filter((slot) => !slot.owned).sort((a, b) => a.position - b.position));
  }

  const liveSlots = gaps?.slots ?? [];
  const missing = liveSlots.filter((slot) => isCounted(slot) && !slot.owned).length;
  const notCountedIds = new Set(liveSlots.filter((slot) => !isCounted(slot)).map((slot) => slot.coin.id));
  const listed = (snapshot ?? []).filter((slot) => !notCountedIds.has(slot.coin.id));

  let body;
  if (gaps && hasNoCountedCoins(gaps)) {
    body = (
      <p data-testid="quick-add-set-no-counted" className="py-2 text-sm text-neutral-700">
        {t('setProgress.noCounted')}
      </p>
    );
  } else if (snapshot === null) {
    body = gapsQuery.isError ? renderLoadFailed(() => void gapsQuery.refetch()) : <ListSkeleton rows={3} />;
  } else if (listed.length === 0) {
    body = (
      <p data-testid="quick-add-set-complete" className="py-2 text-sm text-neutral-700">
        {t('quickAdd.nothingMissing')}
      </p>
    );
  } else {
    body = (
      <>
        <p className="text-sm text-neutral-700">
          <span data-testid="quick-add-set-missing-count" className="font-medium text-text">
            {missing === 1 ? t('quickAdd.missingOne') : fill(t('quickAdd.missing'), { n: missing })}
          </span>{' '}
          {missing > 0 && t('quickAdd.missingHint')}
        </p>
        <ul className="flex flex-col">{listed.map((slot) => renderRow({ ...slot.coin, quantity: 0 }))}</ul>
      </>
    );
  }

  return (
    <div data-testid="quick-add-set-missing" className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="quick-add-set-back"
          onClick={onBack}
          aria-label={t('import.back')}
          className={`inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] text-text hover:bg-neutral-100 ${FOCUS_CLASSES}`}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M12.5 4.5L7 10l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h3 className="min-w-0 text-[17px] font-semibold text-text [overflow-wrap:anywhere]">
          {resolveLocalizedText(set.name, locale)}
        </h3>
      </div>
      {body}
    </div>
  );
}
