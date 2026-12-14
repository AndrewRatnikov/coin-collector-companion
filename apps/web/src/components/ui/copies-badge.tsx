'use client';

import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCopies } from '@/lib/money';

export interface CopiesBadgeProps {
  copies: number;
  /** Default 'copies-badge'. */
  testId?: string;
  className?: string;
}

/** "×N" for an owned coin with more than one copy (R20); renders nothing at 1 copy or fewer. */
export function CopiesBadge({ copies, testId = 'copies-badge', className }: CopiesBadgeProps) {
  const { t, locale } = useTranslation();
  if (copies <= 1) return null;

  const count = formatCopies(copies, locale);
  const classes = [
    'inline-flex flex-none items-center rounded-full bg-accent-800 px-1.5 text-[11px] font-semibold leading-4 text-accent-100 whitespace-nowrap',
    className ?? '',
  ]
    .filter((part) => part !== '')
    .join(' ');

  return (
    <span
      data-testid={testId}
      role="img"
      aria-label={t('ui.coin.copies').split('{n}').join(count)}
      className={classes}
    >
      ×{count}
    </span>
  );
}
