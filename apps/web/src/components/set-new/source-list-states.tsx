'use client';

import { ListSkeleton } from '@/components/ui/list-skeleton';
import { useTranslation } from '@/lib/i18n/i18n-context';

/** First load of a step 1 source list. */
export function SourceListLoading() {
  return (
    <div data-testid="set-new-sources-loading">
      <ListSkeleton />
    </div>
  );
}

/** The first load of a step 1 source list failed. */
export function SourceListError() {
  const { t } = useTranslation();
  return (
    <p data-testid="set-new-sources-error" className="text-sm text-danger">
      {t('common.somethingWentWrong')}
    </p>
  );
}
