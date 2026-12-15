'use client';

import type { MouseEvent } from 'react';
import { FlagIcon } from '@/components/ui/icons';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface ReportIssueLinkProps {
  variant: 'specs' | 'photo';
  signedIn: boolean;
  onOpen: (trigger: HTMLAnchorElement) => void;
}

// Always a real link to /login, so it works in the server HTML and for a signed-out visitor.
// Signed in, a click opens the report drawer instead.
export function ReportIssueLink({ variant, signedIn, onOpen }: ReportIssueLinkProps) {
  const { t } = useTranslation();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!signedIn) return;
    event.preventDefault();
    onOpen(event.currentTarget);
  }

  if (variant === 'photo') {
    return (
      <a
        href="/login"
        data-testid="coin-detail-report-photo-link"
        onClick={handleClick}
        className="underline underline-offset-2 hover:text-accent"
      >
        {t('report.photoLink')}
      </a>
    );
  }

  return (
    <a
      href="/login"
      data-testid="coin-detail-report-link"
      onClick={handleClick}
      className="inline-flex min-h-11 items-center gap-1.5 text-[13px] text-neutral-800 hover:text-accent"
    >
      <FlagIcon className="size-3.5 shrink-0" />
      <span className="underline underline-offset-2">{t('report.link')}</span>
    </a>
  );
}
