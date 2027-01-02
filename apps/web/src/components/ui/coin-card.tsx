'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatCoinLabel, getCoinName, type CatalogCoin, type CoinGrade, type SharedCoinStatus } from '@coin-collector/shared';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Badge } from '@/components/ui/badge';
import { CollectorOnlyBadge } from '@/components/ui/collector-only-badge';
import { CopiesBadge } from '@/components/ui/copies-badge';
import { NoteMark } from '@/components/ui/note-mark';
import { GradeChip } from '@/components/ui/grade-chip';
import { CoinPair } from '@/components/ui/coin-pair';
import { getFrontSide } from '@/lib/coin-sides';
import { StatusToggle, TickIcon, useDelayedPending } from '@/components/ui/status-toggle';
import { UpgradeBadge } from '@/components/ui/upgrade-badge';

export type CoinCardStatus = 'idle' | 'pending' | 'failed';

export interface CoinCardProps {
  coin: CatalogCoin;
  owned: boolean;
  status?: CoinCardStatus;
  visitor?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  onSelect?: () => void;
  hideEyebrow?: boolean;
  /** Passed to the card's StatusToggle as ariaLabel. */
  toggleLabel?: string;
  /** coin-card-status text when not owned (idle). Default t('ui.coin.statusMissing'). */
  missingStatusLabel?: string;
  /** The owner's grade; a chip shows after the status text when owned and graded. Default null. */
  grade?: CoinGrade | null;
  /** API's needsUpgrade for this slot; shows the Upgrade state when owned and not a visitor. Default false. */
  needsUpgrade?: boolean;
  /** 'compact' is the small demo card: no eyebrow or subtitle, no lift, small key-date badge in the body. */
  density?: CoinCardDensity;
  /** Replaces getCoinName(coin).title in coin-card-title (e.g. collector notation "1909-S VDB"). */
  titleOverride?: string;
  /** coin-card-status text when owned (idle). Default t('ui.coin.statusOwned'). */
  ownedStatusLabel?: string;
  /** false: the title is plain text, with no link to the coin page. Default true. */
  linkToCoin?: boolean;
  /** true: an aria-hidden check disc replaces the StatusToggle, so the card has no control. Default false. */
  readOnly?: boolean;
  /** The page's swap state for this coin: its other side in front. Used only with onSwap. */
  swapped?: boolean;
  /** The page keeps the swap. Absent: the card keeps its own swap state (standalone use). */
  onSwap?: () => void;
  /** The owner's number of copies; ×N shows in the well when owned, above 1 and not a visitor. Default 1. */
  copies?: number;
  /** The owner saved a note; the note mark shows after ×N when owned and not a visitor. Default false. */
  hasNote?: boolean;
  /** The API left this coin out of the set's numbers: muted, with a "Collector only" pill. Ignored for visitors. */
  notCounted?: boolean;
  /** What the set's owner shares about this coin; a line under the card's own status, for visitors too. */
  ownerStatus?: SharedCoinStatus;
  /** false: no swap button, the default side always in front; swapped and onSwap are ignored. Default true. */
  swappable?: boolean;
  /**
   * true (with !visitor, !selectMode, !readOnly): the whole card is one toggle button, with an aria-hidden
   * tick in place of the StatusToggle. Callers also pass swappable={false} and linkToCoin={false}, so the
   * button holds no other control. Default false.
   */
  toggleOnCardClick?: boolean;
  /** Set: this line shows under the title in place of eyebrow and subtitle, and the link is named "{title} {seriesLine}". */
  seriesLine?: string;
}

export type CoinCardDensity = 'default' | 'compact';

function noop() {}

/**
 * The non-interactive check disc of a read-only card: solid tick when owned, dashed when missing.
 * Compact cards are too small for a corner check clear of the pair, so there it sits at the end of
 * the status line (its 24px disc takes the line's 20px, so the card keeps its size).
 */
function ReadOnlyCheck({ owned, compact }: { owned: boolean; compact: boolean }) {
  const face = owned
    ? 'bg-accent border-2 border-card text-on-accent shadow-sm'
    : 'bg-card/90 border-[1.5px] border-dashed border-neutral-500 text-neutral-500';
  return (
    <span
      data-testid="coin-card-check"
      aria-hidden="true"
      className={
        compact
          ? 'relative z-[3] -my-0.5 inline-flex flex-none items-center justify-center'
          : 'absolute right-1 top-1 z-[3] inline-flex size-11 items-center justify-center'
      }
    >
      <span className={`flex items-center justify-center rounded-full ${compact ? 'size-6' : 'size-8'} ${face}`}>
        <TickIcon className={compact ? 'size-3' : 'size-4'} />
      </span>
    </span>
  );
}

const OWNER_STATUS_KEYS = {
  owned: 'ui.coin.ownerOwned',
  missing: 'ui.coin.ownerMissing',
  notCounted: 'ui.coin.ownerNotCounted',
} as const;

// A tick, an empty dashed ring, a dash: told apart by shape, not only by color.
const OWNER_STATUS_ICONS = {
  owned: <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />,
  missing: <circle cx="8" cy="8" r="5.25" strokeDasharray="2.75 2.75" />,
  notCounted: <path d="M4 8h8" strokeLinecap="round" />,
} as const;

/** The set owner's mark, in words. It never changes the card's own look, which is the viewer's. */
function OwnerStatusLine({ status, compact }: { status: SharedCoinStatus; compact: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      data-testid="coin-card-owner-status"
      data-owner-status={status}
      className={`mt-1 flex items-start gap-1 text-neutral-800 ${compact ? 'text-[11px]' : 'text-xs'}`}
    >
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
        className="mt-px size-3.5 flex-none"
      >
        {OWNER_STATUS_ICONS[status]}
      </svg>
      <span className="min-w-0">{t(OWNER_STATUS_KEYS[status])}</span>
    </span>
  );
}

/**
 * One coin in a grid: the coin well, the getCoinName block as a stretched link to the coin page,
 * the owner's status line and the round check. Visitors see no status or check; select mode
 * swaps the link and check for a full-card select button. Callers wrap it in an <li>.
 */
export function CoinCard({
  coin,
  owned,
  status = 'idle',
  visitor = false,
  selectMode = false,
  selected = false,
  onToggle = noop,
  onSelect = noop,
  hideEyebrow = false,
  toggleLabel,
  missingStatusLabel,
  grade = null,
  needsUpgrade = false,
  density = 'default',
  titleOverride,
  ownedStatusLabel,
  linkToCoin = true,
  readOnly = false,
  swapped,
  onSwap,
  copies = 1,
  hasNote = false,
  notCounted = false,
  ownerStatus,
  swappable = true,
  toggleOnCardClick = false,
  seriesLine,
}: CoinCardProps) {
  const { t } = useTranslation();
  // Uncontrolled fallback for standalone cards; a page passes swapped and onSwap instead.
  const [ownSwapped, setOwnSwapped] = useState(false);
  const isSwapped = onSwap ? swapped === true : ownSwapped;
  const front = getFrontSide(coin, swappable && isSwapped);
  const handleSwap = onSwap ?? (() => setOwnSwapped((current) => !current));
  const swapLabel = t(front === 'obverse' ? 'ui.coin.showReverseOf' : 'ui.coin.showObverseOf')
    .split('{coin}')
    .join(formatCoinLabel(coin));
  const name = getCoinName(coin);
  const titleText = titleOverride ?? name.title;
  const compact = density === 'compact';
  const wholeCardToggle = toggleOnCardClick && !visitor && !selectMode && !readOnly;
  const series = seriesLine !== undefined && !compact ? seriesLine : undefined;
  const showSaving = useDelayedPending(status === 'pending');

  const ownedLook = owned && !visitor;
  const failed = status === 'failed';
  const upgrade = needsUpgrade && owned && !visitor;
  const dataState = visitor ? 'visitor' : owned ? 'owned' : 'missing';
  // A compact read-only card shows its check in the status line, clear of the pair.
  const inlineCheck = compact && readOnly && !visitor && !selectMode;
  // ×N and the note mark, bottom-left of the well; pointer-events-none keeps the link and select clickable.
  const showCopies = ownedLook && copies > 1;
  const showNote = ownedLook && hasNote;
  const leftOut = notCounted && !visitor;
  // The pill is aria-hidden; screen readers get the same words with the coin's name.
  const leftOutText = leftOut ? `, ${t('ui.coin.collectorOnly')}` : '';

  const rootClasses = [
    'group relative flex flex-col rounded-lg border overflow-hidden',
    'motion-safe:transition motion-safe:duration-150',
    compact ? '' : 'motion-safe:hover:-translate-y-0.5 motion-safe:focus-within:-translate-y-0.5',
    'hover:shadow-md focus-within:shadow-md hover:border-accent focus-within:border-accent',
    ownedLook ? 'bg-accent-100 shadow-sm' : 'bg-neutral-100',
    failed
      ? 'border-danger'
      : upgrade
        ? 'border-dashed border-accent-700'
        : ownedLook
          ? 'border-accent-400'
          : 'border-neutral-300',
    selected ? 'outline-3 outline-accent-700 -outline-offset-2' : '',
  ]
    .filter((part) => part !== '')
    .join(' ');

  const title = (
    <span
      data-testid="coin-card-title"
      className={
        compact
          ? 'font-mono text-[13px] font-medium leading-[1.3] text-text'
          : 'text-[15px] font-semibold leading-[1.3] text-text group-hover:text-accent-700'
      }
    >
      {titleText}
    </span>
  );

  let statusLine = null;
  if (!visitor) {
    if (status === 'pending' && showSaving) {
      statusLine = (
        <span data-testid="coin-card-status" className="italic text-neutral-700">
          {t('ui.coin.statusPending')}
        </span>
      );
    } else if (failed) {
      statusLine = (
        <span data-testid="coin-card-status" role="alert" className="font-medium text-danger">
          {t('ui.coin.statusFailed')}
        </span>
      );
    } else if (owned && upgrade) {
      statusLine = (
        <span data-testid="coin-card-status" className="flex items-center">
          <UpgradeBadge testId="coin-card-upgrade" />
        </span>
      );
    } else if (owned) {
      statusLine = (
        <span data-testid="coin-card-status" className="font-medium text-accent-700">
          {ownedStatusLabel ?? t('ui.coin.statusOwned')}
        </span>
      );
    } else {
      statusLine = (
        <span data-testid="coin-card-status" className="text-neutral-700">
          {missingStatusLabel ?? t('ui.coin.statusMissing')}
        </span>
      );
    }
  }

  const content = (
    <>
      <div
        data-testid="coin-card-well"
        className={`@container relative aspect-[4/3] flex items-center justify-center ${ownedLook ? 'bg-accent-200' : 'bg-neutral-200'}`}
      >
        {coin.isKeyDate && !compact && (
          // z-[3] keeps the whole badge above the discs (z-[2]); right-[52px] keeps it clear of the 44px tick.
          <span
            data-testid="coin-card-key-date"
            className="pointer-events-none absolute left-2 right-[52px] top-2.5 z-[3] flex"
          >
            <Badge variant="key-date" wrap />
          </span>
        )}
        <CoinPair
          coin={coin}
          size="card"
          front={front}
          owned={ownedLook}
          missing={(!owned && !visitor) || leftOut}
          onSwap={selectMode || !swappable ? undefined : handleSwap}
          swapLabel={swapLabel}
        />
        {(showCopies || showNote) && (
          <span className="pointer-events-none absolute bottom-2 left-2 z-[2] flex items-center gap-1">
            {showCopies && <CopiesBadge copies={copies} testId="coin-card-copies" className="pointer-events-none" />}
            {showNote && <NoteMark testId="coin-card-note" className="pointer-events-none" />}
          </span>
        )}
      </div>

      <div className={`flex min-w-0 flex-col gap-px ${compact ? 'px-2 pt-[7px] pb-2' : 'px-3 pt-2.5 pb-3'}`}>
        {name.eyebrow !== '' && !hideEyebrow && !compact && series === undefined && (
          <span data-testid="coin-card-eyebrow" className="truncate text-[11px] font-medium text-neutral-700">
            {name.eyebrow}
          </span>
        )}
        {selectMode || !linkToCoin ? (
          title
        ) : (
          <Link
            data-testid="coin-card-link"
            href={`/catalog/${coin.id}`}
            aria-label={series !== undefined ? `${titleText} ${series}${leftOutText}` : undefined}
            className="after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent-700 group-hover:underline"
          >
            {title}
            {leftOut && <span className="sr-only">{leftOutText}</span>}
          </Link>
        )}
        {series !== undefined ? (
          <span data-testid="coin-card-series" className="text-xs text-neutral-700">
            {series}
          </span>
        ) : (
          !compact && (
            <span data-testid="coin-card-subtitle" className="text-xs text-neutral-700">
              {name.subtitle}
            </span>
          )
        )}
        {leftOut && <CollectorOnlyBadge testId="coin-card-not-counted" className="mt-1" />}

        {statusLine && (
          <div
            className={`mt-1.5 flex min-h-5 items-center justify-between gap-1.5 ${compact ? 'text-[11px]' : 'text-xs'}`}
          >
            {owned && !visitor && grade !== null ? (
              <span className="flex min-w-0 items-center gap-1.5">
                {statusLine}
                <GradeChip grade={grade} testId="coin-card-grade" className="relative z-[3]" />
              </span>
            ) : (
              statusLine
            )}
            {inlineCheck && <ReadOnlyCheck owned={owned} compact />}
            {failed && !wholeCardToggle && (
              <button
                type="button"
                data-testid="coin-card-retry"
                onClick={onToggle}
                className="relative z-[3] cursor-pointer rounded-[var(--radius-md)] px-1.5 font-semibold text-danger underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
              >
                {t('ui.coin.retry')}
              </button>
            )}
          </div>
        )}
        {ownerStatus && <OwnerStatusLine status={ownerStatus} compact={compact} />}
        {compact && coin.isKeyDate && (
          <span className="mt-1 flex">
            <Badge variant="key-date" size="small" />
          </span>
        )}
      </div>
    </>
  );

  return (
    <div
      data-testid="coin-card"
      data-coin-id={coin.id}
      data-state={dataState}
      data-status={status}
      data-selected={selected ? 'true' : 'false'}
      data-key-date={coin.isKeyDate ? 'true' : 'false'}
      data-upgrade={upgrade ? 'true' : 'false'}
      data-not-counted={leftOut ? 'true' : 'false'}
      data-density={density}
      className={rootClasses}
    >
      {wholeCardToggle ? (
        // One button for the whole card: a tap on the picture, title, status or tick marks the coin.
        <button
          type="button"
          data-testid="coin-card-toggle"
          aria-pressed={owned}
          aria-label={
            toggleLabel ??
            t(owned ? 'ui.toggle.markMissing' : 'ui.toggle.markOwned')
              .split('{coin}')
              .join(titleText)
          }
          onClick={onToggle}
          className="flex w-full cursor-pointer flex-col rounded-lg text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-700"
        >
          {content}
          <ReadOnlyCheck owned={owned} compact={false} />
        </button>
      ) : (
        content
      )}

      {!visitor && !selectMode && readOnly && !compact && <ReadOnlyCheck owned={owned} compact={false} />}

      {!visitor && !selectMode && !readOnly && !wholeCardToggle && (
        <StatusToggle
          variant="check"
          owned={owned}
          coinTitle={titleText}
          state={status}
          onToggle={onToggle}
          ariaLabel={toggleLabel}
          className="absolute right-1 top-1 z-[3]"
        />
      )}

      {selectMode && (
        <button
          type="button"
          data-testid="coin-card-select"
          aria-pressed={selected}
          aria-label={`${t('ui.coin.select').split('{coin}').join(name.title)}${leftOutText}`}
          onClick={onSelect}
          className="absolute inset-0 z-[4] cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-700"
        />
      )}
    </div>
  );
}
