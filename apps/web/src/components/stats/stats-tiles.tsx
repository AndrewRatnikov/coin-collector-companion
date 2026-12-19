'use client';

import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCents, formatCount, formatWeight } from './stats-format';
import type { Headline } from './stats-math';
import { StatsNumber } from './stats-shared';

export interface StatsTilesProps {
  headline: Headline;
}

const VALUE_SIZE = 'text-[20px] min-[900px]:text-[24px]';

/** The headline numbers: coins, added this year, weight and paid (the last two only with data). */
export function StatsTiles({ headline }: StatsTilesProps) {
  const { t, locale } = useTranslation();
  const { coins, addedThisYear, weightG, paid } = headline;
  const [main, second] = paid;

  let paidLabel = t('stats.tilePaid');
  if (paid.length === 2) {
    paidLabel = fill(t('stats.tilePaidPlusOne'), {
      amount: formatCents(second.cents, second.currency, locale),
    });
  } else if (paid.length > 2) {
    paidLabel = fill(t('stats.tilePaidPlusMany'), { n: paid.length - 1 });
  }

  return (
    <section
      data-testid="stats-tiles"
      aria-label={t('stats.summaryLabel')}
      className="grid grid-cols-2 gap-[16px] rounded-[var(--radius-lg)] bg-surface px-[18px] py-[16px] min-[900px]:grid-cols-4"
    >
      <StatsNumber
        testId="stats-tile-coins"
        valueTestId="stats-tile-coins-value"
        value={formatCount(coins, locale)}
        label={t(coins === 1 ? 'stats.tileCoinsOne' : 'stats.tileCoinsOther')}
        size={VALUE_SIZE}
      />
      <StatsNumber
        testId="stats-tile-year"
        valueTestId="stats-tile-year-value"
        value={formatCount(addedThisYear, locale)}
        label={t('stats.tileThisYear')}
        size={VALUE_SIZE}
      />
      {weightG !== null && (
        <StatsNumber
          testId="stats-tile-weight"
          valueTestId="stats-tile-weight-value"
          value={formatWeight(weightG, locale)}
          label={t('stats.tileWeight')}
          size={VALUE_SIZE}
        />
      )}
      {main && (
        <StatsNumber
          testId="stats-tile-paid"
          valueTestId="stats-tile-paid-value"
          value={formatCents(main.cents, main.currency, locale)}
          label={paidLabel}
          size={VALUE_SIZE}
        />
      )}
    </section>
  );
}
