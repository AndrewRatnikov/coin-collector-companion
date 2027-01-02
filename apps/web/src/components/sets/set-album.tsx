'use client';

import type { GapSlot, SharedCoinStatus } from '@coin-collector/shared';
import { CoinCard, type CoinCardStatus } from '@/components/ui/coin-card';
import { albumCardName } from '@/lib/set-detail-album';

export interface SetAlbumProps {
  /** One year group's visible slots, already ordered. */
  slots: GapSlot[];
  visitor: boolean;
  selectMode: boolean;
  selectedCoinIds: ReadonlySet<string>;
  statusFor: (coinId: string) => CoinCardStatus;
  /** The card's check and its Retry. */
  onToggle: (slot: GapSlot) => void;
  onSelect: (coinId: string) => void;
  /** The page's swap state: whether this coin's pair shows its other side in front. */
  isSwapped: (coinId: string) => boolean;
  /** Swaps this coin's pair (the page keeps the state, so it survives view and mode switches). */
  onSwap: (coinId: string) => void;
  /** true: each card shows an aria-hidden check disc in place of its toggle (no control). Default false. */
  readOnly?: boolean;
  /** The set owner's shared status by coin id; a coin with no entry gets no owner mark. */
  ownerStatuses?: ReadonlyMap<string, SharedCoinStatus>;
  /** Replaces the cards' own owned and missing texts, e.g. "You own it" beside the owner's marks. */
  viewerLabels?: { owned: string; missing: string };
  /**
   * true: a non-design coin's card is titled by date and mint mark ("1909-S VDB") with its series name
   * smaller below; design series coins keep their usual name. Default false.
   */
  collectorTitles?: boolean;
}

/**
 * The album grid for one year group: a CoinCard per slot, auto-filling ~172px columns on
 * desktop and two columns under 900px.
 */
export function SetAlbum({
  slots,
  visitor,
  selectMode,
  selectedCoinIds,
  statusFor,
  onToggle,
  onSelect,
  isSwapped,
  onSwap,
  readOnly = false,
  ownerStatuses,
  viewerLabels,
  collectorTitles = false,
}: SetAlbumProps) {
  return (
    <ul
      data-testid="set-album-grid"
      className="grid grid-cols-[repeat(auto-fill,minmax(min(172px,100%),1fr))] gap-3.5 max-[899px]:grid-cols-2 max-[899px]:gap-2.5"
    >
      {slots.map((slot) => {
        const card = collectorTitles ? albumCardName(slot.coin) : null;
        return (
          <li key={slot.id} data-testid="set-album-item" data-coin-id={slot.coin.id}>
            <CoinCard
              coin={slot.coin}
              owned={slot.owned}
              grade={slot.grade}
              copies={slot.quantity ?? 1}
              needsUpgrade={slot.needsUpgrade === true}
              notCounted={slot.notCounted === true}
              status={visitor ? 'idle' : statusFor(slot.coin.id)}
              visitor={visitor}
              readOnly={readOnly}
              selectMode={selectMode}
              selected={selectMode && selectedCoinIds.has(slot.coin.id)}
              onToggle={() => onToggle(slot)}
              onSelect={() => onSelect(slot.coin.id)}
              swapped={isSwapped(slot.coin.id)}
              onSwap={() => onSwap(slot.coin.id)}
              ownerStatus={ownerStatuses?.get(slot.coin.id)}
              ownedStatusLabel={viewerLabels?.owned}
              missingStatusLabel={viewerLabels?.missing}
              titleOverride={card?.title}
              seriesLine={card?.series}
            />
          </li>
        );
      })}
    </ul>
  );
}
