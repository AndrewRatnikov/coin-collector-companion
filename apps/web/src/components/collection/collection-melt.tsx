'use client';

import { PRECIOUS_METALS } from '@coin-collector/shared';
import type { PreciousMetal } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useCollectionMelt } from '@/lib/hooks/use-collection-melt';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { formatSpotDate, formatUsd } from '@/lib/melt';

const METAL_KEYS: Record<PreciousMetal, MessageKey> = {
  silver: 'collection.meltSilver',
  gold: 'collection.meltGold',
};

/** What the silver and gold in the whole collection is worth, whatever the page's filters say. */
export function CollectionMelt() {
  const { t, locale } = useTranslation();
  const { data } = useCollectionMelt();
  // A total of 0 means none owned; null means owned, but with no price to value it.
  if (!data || PRECIOUS_METALS.every((metal) => data[metal].totalUsd === 0)) return null;

  return (
    <div data-testid="collection-melt" className="flex flex-col gap-1 text-sm text-neutral-700">
      {data.totalUsd !== null && (
        <p data-testid="collection-melt-total" className="font-mono text-[15px] tabular-nums text-text">
          {fill(t('collection.meltTotal'), { value: formatUsd(data.totalUsd, locale) })}
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {PRECIOUS_METALS.map((metal) => {
          const { totalUsd, spot } = data[metal];
          return (
            <li key={metal} data-testid={`collection-melt-${metal}`} className="flex flex-wrap items-baseline gap-x-2">
              <span>{t(METAL_KEYS[metal])}</span>
              {totalUsd === null ? (
                <span>{t('collection.meltNoPrice')}</span>
              ) : (
                <span data-testid={`collection-melt-${metal}-amount`} className="font-mono tabular-nums text-text">
                  {formatUsd(totalUsd, locale)}
                </span>
              )}
              {spot && (
                <span data-testid={`collection-melt-${metal}-spot`}>
                  {fill(t('collection.meltSpot'), {
                    price: formatUsd(spot.pricePerOztUsd, locale),
                    date: formatSpotDate(spot.fetchedAt, locale),
                  })}
                </span>
              )}
              {spot?.stale && (
                <span data-testid={`collection-melt-${metal}-stale`} className="font-semibold text-text">
                  {t('collection.meltStale')}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p data-testid="collection-melt-note" className="max-w-[60ch] text-xs">
        {t('collection.meltNote')}
      </p>
    </div>
  );
}
