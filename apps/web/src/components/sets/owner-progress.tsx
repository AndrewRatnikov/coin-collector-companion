'use client';

import type { SharedSetProgress } from '@coin-collector/shared';
import { CheckIcon } from '@/components/ui/icons';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { hasNoCountedCoins } from '@/lib/not-counted';

export interface OwnerProgressProps {
  progress: SharedSetProgress;
  missingOnly: boolean;
  onMissingOnlyChange: (value: boolean) => void;
}

/** What the set's owner has, on its public page, with the "Missing only" filter. Nothing for an empty set. */
export function OwnerProgress({ progress, missingOnly, onMissingOnlyChange }: OwnerProgressProps) {
  const { t } = useTranslation();
  const { ownedCount, totalCount, notCountedCount } = progress;
  const noneCounted = hasNoCountedCoins(progress);
  if (totalCount === 0 && !noneCounted) return null;

  return (
    <section
      data-testid="public-set-owner-progress"
      aria-label={t('publicSetDetail.ownerSectionLabel')}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[var(--radius-lg)] border border-divider bg-surface px-4 py-3"
    >
      {noneCounted ? (
        <p data-testid="public-set-owner-no-counted" className="text-sm text-text">
          {t('publicSetDetail.ownerNoCounted')}
        </p>
      ) : (
        <>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p data-testid="public-set-owner-summary" className="text-[15px] font-medium text-text">
              {fill(t(totalCount === 1 ? 'publicSetDetail.ownerHasOne' : 'publicSetDetail.ownerHas'), {
                owned: ownedCount,
                total: totalCount,
                percent: Math.round((ownedCount / totalCount) * 100),
              })}
            </p>
            {notCountedCount > 0 && (
              <p data-testid="public-set-owner-not-counted" className="text-[13px] text-neutral-700">
                {notCountedCount === 1
                  ? t('setProgress.notCountedOne')
                  : fill(t('setProgress.notCountedOther'), { n: notCountedCount })}
              </p>
            )}
          </div>
          <button
            type="button"
            data-testid="public-set-owner-missing-only"
            aria-pressed={missingOnly}
            onClick={() => onMissingOnlyChange(!missingOnly)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border border-neutral-400 bg-card px-4 text-sm font-medium text-text hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 aria-pressed:border-accent-700 aria-pressed:bg-accent-100 aria-pressed:text-accent-800"
          >
            {missingOnly && <CheckIcon />}
            {t('publicSetDetail.ownerMissingOnly')}
          </button>
        </>
      )}
    </section>
  );
}
