'use client';

import type { GapSlot } from '@coin-collector/shared';
import { SetAlbum } from '@/components/sets/set-album';
import { SetYearGroup } from '@/components/sets/set-year-group';
import { useCoinSwap } from '@/lib/hooks/use-coin-swap';
import { buildDetailSlots, type SetDetailCoin } from '@/lib/set-detail-album';
import { buildYearGroups } from '@/lib/set-page';

export interface SetDetailAlbumProps {
  coins: readonly SetDetailCoin[];
  /** The viewer's own progress slots; null for a visitor, while loading, or when the request failed. */
  viewerSlots: readonly GapSlot[] | null;
  /** The root's data-testid: 'canonical-set-album' | 'public-set-album'. */
  testId: string;
}

const NO_SELECTION: ReadonlySet<string> = new Set();

function noop() {}

function idle() {
  return 'idle' as const;
}

/**
 * The read-only album of a checklist or a collector's set: the set's own coins grouped by year.
 * Visitors (viewerSlots null) get plain cards and year-only headers; signed-in viewers get their
 * owned and missing marks and grades, with no control on the cards. The first render is the
 * visitor version, so every coin's name and link is in the server HTML.
 */
export function SetDetailAlbum({ coins, viewerSlots, testId }: SetDetailAlbumProps) {
  const groups = buildYearGroups(buildDetailSlots(coins, viewerSlots));
  const coinSwap = useCoinSwap(groups.flatMap((group) => group.slots.map((slot) => slot.coin.id)));

  if (coins.length === 0) return null;

  const visitor = viewerSlots === null;

  return (
    <div data-testid={testId} className="flex flex-col gap-8">
      {groups.map((group) => (
        <SetYearGroup
          key={group.year}
          year={group.year}
          ownedCount={group.ownedCount}
          totalCount={visitor ? 0 : group.totalCount}
          markAllCount={0}
        >
          <SetAlbum
            slots={group.slots}
            visitor={visitor}
            readOnly
            selectMode={false}
            selectedCoinIds={NO_SELECTION}
            statusFor={idle}
            onToggle={noop}
            onSelect={noop}
            isSwapped={coinSwap.isSwapped}
            onSwap={coinSwap.toggle}
          />
        </SetYearGroup>
      ))}
    </div>
  );
}
