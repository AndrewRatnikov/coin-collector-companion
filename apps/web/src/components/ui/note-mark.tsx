'use client';

import { useTranslation } from '@/lib/i18n/i18n-context';

export interface NoteMarkProps {
  /** Default 'note-mark'. */
  testId?: string;
  className?: string;
}

/** A small document icon saying the coin has a private note (R20). Never shows the note. */
export function NoteMark({ testId = 'note-mark', className }: NoteMarkProps) {
  const { t } = useTranslation();
  const classes = ['inline-flex flex-none items-center text-neutral-700', className ?? '']
    .filter((part) => part !== '')
    .join(' ');

  return (
    <span data-testid={testId} role="img" aria-label={t('ui.coin.hasNote')} className={classes}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path
          d="M3.5 1.5h4.75L11 4.25v8.25h-7.5v-11Z"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M8 1.5v3h3M5.25 7.5h3.5M5.25 9.75h3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    </span>
  );
}
