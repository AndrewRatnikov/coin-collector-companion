'use client';

import { fill } from '@/lib/fill-template';
import type { SavedNotice } from '@/lib/hooks/use-saved-list';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatSavedAt } from '@/lib/saved-lists';

/** The line above a want list that isn't fresh. Also printed, so the paper shows its date. */
export function SavedListNotice({ notice }: { notice: SavedNotice }) {
  const { t, locale } = useTranslation();
  const template = t(notice.offline ? 'wantList.savedOffline' : 'wantList.savedNotRefreshed');
  return (
    <p
      data-testid="saved-list-notice"
      role="status"
      className="rounded-[var(--radius-md)] border border-divider bg-surface px-3 py-2 text-sm text-text"
    >
      {fill(template, { date: formatSavedAt(notice.savedAt, locale) })}
    </p>
  );
}

/** Shown when there is no connection and no saved copy of the list. */
export function SavedListMissing() {
  const { t } = useTranslation();
  return (
    <p data-testid="saved-list-missing" className="text-sm text-text">
      {t('wantList.notSaved')}
    </p>
  );
}
