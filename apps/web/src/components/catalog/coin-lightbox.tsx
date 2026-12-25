'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  formatCoinLabel,
  getCoinName,
  type CatalogCoin,
  type CoinSide,
} from '@coin-collector/shared';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '@/components/ui/icons';
import { PlaceholderCoin } from '@/components/ui/placeholder-coin';
import { coinCountryDisplayName } from '@/lib/catalog-seo';
import {
  formatExamplePhotoCoin,
  getCombinedPhoto,
  getExamplePhoto,
  getOtherSide,
  getSideCaption,
  getSidePhoto,
  hasSidePhoto,
  type SideCaption,
} from '@/lib/coin-sides';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

export interface CoinLightboxProps {
  coin: CatalogCoin;
  /** The page it opens on: the side in front on the plate. */
  initialSide: CoinSide;
  onClose: () => void;
}

type Translate = (key: MessageKey) => string;

/**
 * The attribution line of a side caption, shared by the coin page plate and the lightbox:
 * "Image: {source}, {licence}" (unknown source named, licence only when recorded), or
 * "Images: {source}, {licence}" when both sides share them. Null when the side has no photo.
 */
export function formatSideCaption(t: Translate, caption: SideCaption): string | null {
  if (caption.kind === 'none') return null;
  const source = caption.photo.source?.trim() ?? '';
  const license = caption.photo.license?.trim() ?? '';
  if (caption.kind === 'both')
    return `${t('coinDetail.imagesAttributionPrefix')} ${source}, ${license}`;
  const shownSource = source !== '' ? source : t('coinDetail.unknownSource');
  return `${t('coinDetail.imageAttributionPrefix')} ${shownSource}${license !== '' ? `, ${license}` : ''}`;
}

/**
 * "Example photo: 1880-S Morgan Dollar" when the side's photo shows another coin of the same
 * design (getExamplePhoto), else null. Shared by the coin page plate and the lightbox.
 */
export function formatExamplePhotoNote(t: Translate, coin: CatalogCoin, side: CoinSide): string | null {
  const example = getExamplePhoto(coin, side);
  if (!example) return null;
  return fill(t('coinDetail.examplePhoto'), { coin: formatExamplePhotoCoin(coin, example) });
}

const SWIPE_MIN_PX = 40;

const CONTROL =
  'flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-white/35 text-white ' +
  'hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/**
 * The coin page's large view, rendered only while open. Two pages, obverse (1) then reverse (2),
 * wrapping round; a combined photo is one page of the whole photo unless it fails to load.
 * Focus starts on Close and is trapped among Close, Previous and Next; Esc closes, the arrow
 * keys and a horizontal swipe page. Paging never changes the plate's front side.
 */
export function CoinLightbox({ coin, initialSide, onClose }: CoinLightboxProps) {
  const { t } = useTranslation();
  const [side, setSide] = useState<CoinSide>(initialSide);
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(() => new Set());
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const swipeStartX = useRef<number | null>(null);

  const combined = getCombinedPhoto(coin);
  const combinedMode = combined !== null && !failedUrls.has(combined.url);
  const coinLabel = formatCoinLabel(coin);

  function markFailed(url: string) {
    setFailedUrls((current) => (current.has(url) ? current : new Set([...current, url])));
  }

  function page() {
    // Two pages: forward and back both land on the other side.
    setSide((current) => getOtherSide(current));
  }

  // The latest values for the document listener, which is attached once.
  const latest = useRef({ combinedMode, onClose });
  useEffect(() => {
    latest.current = { combinedMode, onClose };
  });

  useEffect(() => {
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        latest.current.onClose();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (latest.current.combinedMode) return;
        event.preventDefault();
        setSide((current) => getOtherSide(current));
        return;
      }
      if (event.key === 'Tab') {
        const controls = [closeRef.current, previousRef.current, nextRef.current].filter(
          (control): control is HTMLButtonElement => control !== null,
        );
        if (controls.length === 0) return;
        event.preventDefault();
        const index = controls.indexOf(document.activeElement as HTMLButtonElement);
        const step = event.shiftKey ? -1 : 1;
        const nextIndex =
          index === -1
            ? event.shiftKey
              ? controls.length - 1
              : 0
            : (index + step + controls.length) % controls.length;
        controls[nextIndex].focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    swipeStartX.current = event.clientX;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = swipeStartX.current;
    swipeStartX.current = null;
    if (start === null || combinedMode) return;
    if (Math.abs(event.clientX - start) > SWIPE_MIN_PX) page();
  }

  const label = combinedMode
    ? fill(t('coinDetail.lightboxLabelBoth'), { coin: coinLabel })
    : fill(
        t(
          side === 'obverse'
            ? 'coinDetail.lightboxLabelObverse'
            : 'coinDetail.lightboxLabelReverse',
        ),
        {
          coin: coinLabel,
        },
      );
  const captionText =
    formatSideCaption(t, getSideCaption(coin, side)) ?? t('coinDetail.noSidePhoto');
  // A combined page shows both sides; example photos are per side only.
  const exampleNote = combined && combinedMode ? null : formatExamplePhotoNote(t, coin, side);

  let item;
  if (combined && combinedMode) {
    item = (
      <div
        data-testid="coin-lightbox-item"
        data-side="both"
        data-kind="combined"
        className="flex w-[960px] max-w-full items-center justify-center motion-safe:transition-opacity motion-safe:duration-150"
      >
        <img
          data-testid="coin-lightbox-image"
          src={combined.url}
          alt={fill(t('coinDetail.bothSidesAlt'), { coin: coinLabel })}
          onError={() => markFailed(combined.url)}
          className="h-auto max-h-[70vh] w-full object-contain"
        />
      </div>
    );
  } else {
    const photo = combined ? null : getSidePhoto(coin, side);
    const showPhoto = photo !== null && !failedUrls.has(photo.url);
    const photoAlt = fill(
      t(side === 'obverse' ? 'coinDetail.obverseAlt' : 'coinDetail.reverseAlt'),
      { coin: coinLabel },
    );
    const placeholderAlt = hasSidePhoto(coin, side)
      ? photoAlt
      : fill(
          t(
            side === 'obverse'
              ? 'coinDetail.obversePlaceholderAlt'
              : 'coinDetail.reversePlaceholderAlt',
          ),
          {
            coin: coinLabel,
          },
        );
    item = (
      <div
        key={side}
        data-testid="coin-lightbox-item"
        data-side={side}
        data-kind={showPhoto ? 'photo' : 'placeholder'}
        className="flex size-[520px] max-w-full items-center justify-center max-[899px]:size-[350px] motion-safe:transition-opacity motion-safe:duration-150"
      >
        {showPhoto ? (
          <img
            data-testid="coin-lightbox-image"
            src={photo.url}
            alt={photoAlt}
            onError={() => markFailed(photo.url)}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <div className="@container w-full">
            <PlaceholderCoin
              size="lightbox"
              side={side}
              denomination={coin.denomination}
              material={coin.material}
              year={coin.year}
              mintMark={coin.mintMark}
              country={coinCountryDisplayName(coin.country)}
              alt={placeholderAlt}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="coin-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 grid grid-cols-2 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 bg-lightbox-backdrop pt-[calc(var(--spacing-4)+var(--safe-top))] pr-[calc(var(--spacing-4)+var(--safe-right))] pb-[calc(var(--spacing-4)+var(--safe-bottom))] pl-[calc(var(--spacing-4)+var(--safe-left))] text-white min-[900px]:grid-cols-[44px_minmax(0,1fr)_44px] min-[900px]:grid-rows-[auto_minmax(0,1fr)] min-[900px]:gap-6 min-[900px]:pt-[calc(var(--spacing-8)+var(--safe-top))] min-[900px]:pr-[calc(var(--spacing-8)+var(--safe-right))] min-[900px]:pb-[calc(var(--spacing-8)+var(--safe-bottom))] min-[900px]:pl-[calc(var(--spacing-8)+var(--safe-left))]"
    >
      <div className="col-span-full flex items-center gap-4">
        <h2
          data-testid="coin-lightbox-title"
          className="min-w-0 flex-1 truncate font-heading text-[22px] font-semibold leading-tight"
        >
          {getCoinName(coin).title}
        </h2>
        {!combinedMode && (
          <span
            data-testid="coin-lightbox-counter"
            aria-live="polite"
            className="font-mono text-sm tabular-nums"
          >
            {fill(t('coinDetail.lightboxCounter'), {
              n: side === 'obverse' ? 1 : 2,
              total: 2,
            })}
          </span>
        )}
        <button
          ref={closeRef}
          type="button"
          data-testid="coin-lightbox-close"
          aria-label={t('coinDetail.lightboxClose')}
          onClick={onClose}
          className={CONTROL}
        >
          <CloseIcon />
        </button>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="col-span-2 row-start-2 flex min-h-0 flex-col items-center justify-center gap-3 touch-pan-y min-[900px]:col-span-1 min-[900px]:col-start-2"
      >
        {item}
        {exampleNote !== null && (
          <p data-testid="coin-lightbox-example-photo" className="text-center text-xs text-white">
            {exampleNote}
          </p>
        )}
        <p data-testid="coin-lightbox-caption" className="text-center text-xs text-white/80">
          {captionText}
        </p>
      </div>

      {!combinedMode && (
        <>
          <button
            ref={previousRef}
            type="button"
            data-testid="coin-lightbox-previous"
            aria-label={t('coinDetail.lightboxPrevious')}
            onClick={page}
            className={`${CONTROL} row-start-3 px-3 min-[900px]:col-start-1 min-[900px]:row-start-2 min-[900px]:self-center min-[900px]:px-0`}
          >
            <ChevronLeftIcon className="max-[899px]:hidden" />
            <span className="text-sm font-medium min-[900px]:hidden">
              ‹ {t('coinDetail.lightboxPreviousShort')}
            </span>
          </button>
          <button
            ref={nextRef}
            type="button"
            data-testid="coin-lightbox-next"
            aria-label={t('coinDetail.lightboxNext')}
            onClick={page}
            className={`${CONTROL} row-start-3 px-3 min-[900px]:col-start-3 min-[900px]:row-start-2 min-[900px]:self-center min-[900px]:px-0`}
          >
            <ChevronRightIcon className="max-[899px]:hidden" />
            <span className="text-sm font-medium min-[900px]:hidden">
              {t('coinDetail.lightboxNextShort')} ›
            </span>
          </button>
        </>
      )}
    </div>
  );
}
