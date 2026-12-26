'use client';

import Link from 'next/link';
import type { UserSetListItem, UserSetsSummaryResponse } from '@coin-collector/shared';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import { getClosestToComplete } from '@/lib/my-sets';
import { hasNoCountedCoins } from '@/lib/not-counted';

export interface MySetsSummaryProps {
  sets: UserSetListItem[];
  summary: UserSetsSummaryResponse;
}

// One cell of the desktop strip; the strip box draws the background and the dividers.
const TILE_CLASS = 'flex min-w-0 flex-col gap-1 px-[18px]';
const VALUE_CLASS =
  'font-mono text-[28px] font-medium leading-[1.1] lining-nums tabular-nums text-text';
const LABEL_CLASS = 'text-[13px] text-neutral-800';
const LINK_CLASS =
  'mt-1 w-fit text-[13px] text-accent-700 underline underline-offset-2 hover:text-accent-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/**
 * The My sets summary strip: coins missing across sets, the set closest to complete and collection
 * size on desktop; a shorter strip with the missing count and the closest set on phones.
 */
export function MySetsSummary({ sets, summary }: MySetsSummaryProps) {
  const { t, locale } = useTranslation();
  const closest = getClosestToComplete(sets);
  const anySetCountsCoins = sets.some((set) => set.totalCount > 0);

  let closestBody;
  if (closest) {
    const toGo = closest.totalCount - closest.ownedCount;
    const toGoText =
      toGo === 1
        ? t('dashboard.tileClosestToGoOne')
        : t('dashboard.tileClosestToGoMany').split('{n}').join(String(toGo));
    closestBody = (
      <>
        <span
          data-testid="dashboard-tile-closest-name"
          className="text-[17px] font-semibold leading-[1.3] text-text [overflow-wrap:anywhere]"
        >
          {resolveLocalizedText(closest.name, locale)}
        </span>
        <span data-testid="dashboard-tile-closest-detail" className={LABEL_CLASS}>
          {toGoText}
          {closest.firstMissing ? ` · ${closest.firstMissing}` : ''}
        </span>
      </>
    );
  } else if (anySetCountsCoins) {
    closestBody = (
      <span
        data-testid="dashboard-tile-closest-complete"
        className="flex flex-wrap items-center gap-2 text-[17px] font-semibold leading-[1.3] text-text"
      >
        {t('dashboard.tileClosestComplete')}
        <Badge variant="complete" />
      </span>
    );
  } else if (sets.some(hasNoCountedCoins)) {
    closestBody = (
      <span data-testid="dashboard-tile-closest-no-counted" className={LABEL_CLASS}>
        {t('dashboard.tileClosestNoCounted')}
      </span>
    );
  } else {
    closestBody = (
      <span data-testid="dashboard-tile-closest-no-coins" className={LABEL_CLASS}>
        {t('dashboard.tileClosestNoCoins')}
      </span>
    );
  }

  const stripMissingText =
    summary.uniqueMissingCount === 1
      ? t('dashboard.stripMissingOne')
      : t('dashboard.stripMissing').split('{n}').join(String(summary.uniqueMissingCount));

  let stripClosest = null;
  if (closest) {
    const toGo = String(closest.totalCount - closest.ownedCount);
    // Split around {name} so the name can sit in its own truncating span.
    const [before, after = ''] = t('dashboard.stripClosest').split('{name}');
    stripClosest = (
      <Link
        data-testid="dashboard-strip-closest"
        href={`/sets/${closest.id}`}
        className="flex min-w-0 items-baseline whitespace-pre text-[13px] text-accent-700 underline underline-offset-2 hover:text-accent-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
      >
        {before.split('{n}').join(toGo)}
        <span data-testid="dashboard-strip-closest-name" className="min-w-0 truncate font-semibold">
          {resolveLocalizedText(closest.name, locale)}
        </span>
        {after.split('{n}').join(toGo)}
      </Link>
    );
  }

  return (
    <section data-testid="dashboard-summary" aria-label={t('dashboard.summaryLabel')}>
      <div className="grid grid-cols-3 divide-x divide-neutral-300 rounded-[7px] bg-surface py-[14px] max-[899px]:hidden">
        <div data-testid="dashboard-tile-missing" className={TILE_CLASS}>
          <span data-testid="dashboard-tile-missing-value" className={VALUE_CLASS}>
            {summary.uniqueMissingCount}
          </span>
          <span className={LABEL_CLASS}>{t('dashboard.tileMissingLabel')}</span>
          {summary.uniqueMissingCount > 0 && (
            <Link
              data-testid="dashboard-tile-missing-link"
              href="/want-list"
              className={LINK_CLASS}
            >
              {t('dashboard.tileMissingLink')}
            </Link>
          )}
        </div>

        <div data-testid="dashboard-tile-closest" className={TILE_CLASS}>
          <span className={LABEL_CLASS}>{t('dashboard.tileClosestLabel')}</span>
          {closestBody}
        </div>

        <div data-testid="dashboard-tile-collection" className={TILE_CLASS}>
          <span data-testid="dashboard-tile-collection-value" className={VALUE_CLASS}>
            {summary.collectionCount}
          </span>
          <span className={LABEL_CLASS}>{t('dashboard.tileCollectionLabel')}</span>
          <div className="flex flex-wrap gap-x-[16px]">
            <Link
              data-testid="dashboard-tile-collection-link"
              href="/collection"
              className={LINK_CLASS}
            >
              {t('dashboard.tileCollectionLink')}
            </Link>
            <Link
              data-testid="dashboard-tile-stats-link"
              href="/dashboard/stats"
              className={LINK_CLASS}
            >
              {t('stats.openLink')}
            </Link>
          </div>
        </div>
      </div>

      <div
        data-testid="dashboard-strip-phone"
        className="flex flex-col gap-1 rounded-[7px] bg-surface px-4 py-[10px] min-[900px]:hidden"
      >
        <span data-testid="dashboard-strip-missing" className="text-[13px] font-medium text-text">
          {stripMissingText}
        </span>
        {stripClosest}
        <Link
          data-testid="dashboard-strip-stats-link"
          href="/dashboard/stats"
          className="-mb-[6px] w-fit py-[8px] text-[13px] text-accent-700 underline underline-offset-2 hover:text-accent-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
        >
          {t('stats.openLink')}
        </Link>
      </div>
    </section>
  );
}
