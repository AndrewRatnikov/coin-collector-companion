'use client';

import type { CoinMelt, PreciousMetal } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useCoinMelt } from '@/lib/hooks/use-coin-melt';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { formatSpotDate, formatUsd } from '@/lib/melt';

const SPOT_KEYS: Record<PreciousMetal, MessageKey> = {
  silver: 'coinDetail.meltSpotSilver',
  gold: 'coinDetail.meltSpotGold',
};

interface CoinMeltValueProps {
  coinId: string;
  /** From the page's own data, which may have been cached for days. null: no price was stored yet. */
  melt: CoinMelt | null;
}

/** What the silver or gold in the coin is worth at the latest spot price. */
export function CoinMeltValue({ coinId, melt: initialMelt }: CoinMeltValueProps) {
  const { t, locale } = useTranslation();
  const { melt, stale } = useCoinMelt(coinId, initialMelt);
  if (melt === null) return null;

  return (
    <section data-testid="coin-melt-value" className="flex flex-col gap-1 text-sm text-neutral-700">
      <p data-testid="coin-melt-amount" className="font-mono text-base tabular-nums text-text">
        {fill(t('coinDetail.meltValue'), { value: formatUsd(melt.valueUsd, locale) })}
      </p>
      <p className="flex flex-wrap gap-x-3">
        <span data-testid="coin-melt-spot">
          {fill(t(SPOT_KEYS[melt.metal]), {
            price: formatUsd(melt.spot.pricePerOztUsd, locale),
            date: formatSpotDate(melt.spot.fetchedAt, locale),
          })}
        </span>
        {stale && (
          <span data-testid="coin-melt-stale" className="font-semibold text-text">
            {t('coinDetail.meltStale')}
          </span>
        )}
      </p>
      <p data-testid="coin-melt-note" className="text-xs">
        {t('coinDetail.meltNote')}
      </p>
    </section>
  );
}
