'use client';

import { useTranslation } from '@/lib/i18n/i18n-context';

export interface CollectorOnlyBadgeProps {
  testId: string;
  className?: string;
}

/**
 * The visible "Collector only" pill of a coin that doesn't count in its set. Hidden from screen
 * readers: the coin's link (or select button) says the same words, so they aren't read twice.
 */
export function CollectorOnlyBadge({ testId, className }: CollectorOnlyBadgeProps) {
  const { t } = useTranslation();
  const classes = [
    'inline-flex w-fit flex-none items-center rounded-full border border-neutral-400 bg-card px-1.5 text-[11px] font-medium leading-4 text-neutral-700',
    className ?? '',
  ]
    .filter((part) => part !== '')
    .join(' ');

  return (
    <span data-testid={testId} aria-hidden="true" className={classes}>
      {t('ui.coin.collectorOnly')}
    </span>
  );
}
