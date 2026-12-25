'use client';

import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { formatCoinLabel, type CatalogCoin, type CoinSide } from '@coin-collector/shared';
import { Badge } from '@/components/ui/badge';
import { CoinPair } from '@/components/ui/coin-pair';
import { ZoomIcon } from '@/components/ui/icons';
import {
  CoinLightbox,
  formatExamplePhotoNote,
  formatSideCaption,
} from '@/components/catalog/coin-lightbox';
import { getCombinedPhoto, getFrontSide, getSideCaption, hasSidePhoto } from '@/lib/coin-sides';
import { fill } from '@/lib/fill-template';
import { useCoinSwap } from '@/lib/hooks/use-coin-swap';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface CoinPlateProps {
  coin: CatalogCoin;
  owned: boolean;
  /** Ends the photo attribution after " · " (never the "no photo" caption). */
  photoReportLink?: ReactNode;
}

/**
 * The coin page plate: a 5:4 box with the coin's swappable pair, the key-date badge, the
 * magnifier that opens the lightbox on the side in front, and a caption for that side (with
 * "Example photo: …" first when the photo shows another coin of the design).
 * The swap is this page's own state (never stored); the lightbox never changes it.
 */
export function CoinPlate({ coin, owned, photoReportLink }: CoinPlateProps) {
  const { t } = useTranslation();
  const coinSwap = useCoinSwap([coin.id]);
  const front = getFrontSide(coin, coinSwap.isSwapped(coin.id));
  const [lightboxSide, setLightboxSide] = useState<CoinSide | null>(null);
  const magnifierRef = useRef<HTMLButtonElement>(null);

  const label = formatCoinLabel(coin);
  const discAlts: Record<CoinSide, string> = {
    obverse: fill(
      t(
        hasSidePhoto(coin, 'obverse')
          ? 'coinDetail.obverseAlt'
          : 'coinDetail.obversePlaceholderAlt',
      ),
      { coin: label },
    ),
    reverse: fill(
      t(
        hasSidePhoto(coin, 'reverse')
          ? 'coinDetail.reverseAlt'
          : 'coinDetail.reversePlaceholderAlt',
      ),
      { coin: label },
    ),
  };
  const magnifierLabel = getCombinedPhoto(coin)
    ? t('coinDetail.viewBothLarger')
    : t(front === 'obverse' ? 'coinDetail.viewObverseLarger' : 'coinDetail.viewReverseLarger');
  const attribution = formatSideCaption(t, getSideCaption(coin, front));
  const exampleNote = formatExamplePhotoNote(t, coin, front);

  function closeLightbox() {
    setLightboxSide(null);
    magnifierRef.current?.focus();
  }

  return (
    <>
      <figure
        data-testid="coin-detail-plate"
        data-owned={owned ? 'true' : 'false'}
        className="flex flex-col gap-2"
      >
        <div
          className={`relative @container flex aspect-[5/4] w-full items-center justify-center rounded-[var(--radius-lg)] border motion-safe:transition-colors ${
            owned ? 'border-accent-400 bg-accent-200' : 'border-neutral-300 bg-neutral-200'
          }`}
        >
          {coin.isKeyDate && (
            <span data-testid="coin-detail-key-date-badge" className="absolute left-4 top-4 z-[4]">
              <Badge variant="key-date">★ {t('coinDetail.keyDateBadge')}</Badge>
            </span>
          )}
          <CoinPair
            coin={coin}
            size="plate"
            front={front}
            owned={owned}
            onSwap={() => coinSwap.toggle(coin.id)}
            swapLabel={t(front === 'obverse' ? 'coinDetail.showReverse' : 'coinDetail.showObverse')}
            discAlts={discAlts}
          />
          <button
            ref={magnifierRef}
            type="button"
            data-testid="coin-detail-magnifier"
            aria-label={magnifierLabel}
            title={t('coinDetail.viewLarger')}
            onClick={() => setLightboxSide(front)}
            className="absolute bottom-3 right-3 z-[4] flex size-11 cursor-zoom-in items-center justify-center rounded-[4px] border border-neutral-300 bg-card text-text hover:border-accent-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
          >
            <ZoomIcon />
          </button>
        </div>
        <figcaption data-testid="coin-detail-caption" className="text-xs text-neutral-700">
          {exampleNote !== null && (
            <p data-testid="coin-detail-example-photo" className="text-text">
              {exampleNote}
            </p>
          )}
          {attribution !== null ? (
            <p data-testid="coin-detail-attribution">
              {attribution}
              {photoReportLink && (
                <>
                  <span aria-hidden="true"> · </span>
                  {photoReportLink}
                </>
              )}
            </p>
          ) : (
            <p data-testid="coin-detail-no-photo">{t('coinDetail.noSidePhoto')}</p>
          )}
        </figcaption>
      </figure>
      {lightboxSide !== null && (
        <CoinLightbox coin={coin} initialSide={lightboxSide} onClose={closeLightbox} />
      )}
    </>
  );
}
