'use client';

import type { GapSlot, SharedCoinStatus } from '@coin-collector/shared';
import { SetAlbum } from '@/components/sets/set-album';
import { SetYearGroup } from '@/components/sets/set-year-group';
import { useCoinSwap } from '@/lib/hooks/use-coin-swap';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { buildDetailSlots, keepOwnerMissing, type SetDetailCoin } from '@/lib/set-detail-album';
import { buildYearGroups } from '@/lib/set-page';

export interface SetDetailAlbumProps {
  coins: readonly SetDetailCoin[];
  /** The viewer's own progress slots; null for a visitor, while loading, or when the request failed. */
  viewerSlots: readonly GapSlot[] | null;
  /** The root's data-testid: 'canonical-set-album' | 'public-set-album'. */
  testId: string;
  /** The owner's shared progress; absent or null on a checklist and while it isn't shown. */
  owner?: { statuses: ReadonlyMap<string, SharedCoinStatus>; missingOnly: boolean } | null;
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
 *
 * With `owner`, each card also carries the owner's mark and the viewer's own texts say "You".
 * "Missing only" hides cards; the year counts stay the viewer's over the whole year.
 */
export function SetDetailAlbum({ coins, viewerSlots, testId, owner = null }: SetDetailAlbumProps) {
  const { t } = useTranslation();
  const allGroups = buildYearGroups(buildDetailSlots(coins, viewerSlots));
  const missingOnly = owner !== null && owner.missingOnly;
  const groups = missingOnly ? keepOwnerMissing(allGroups, owner.statuses) : allGroups;
  const coinSwap = useCoinSwap(groups.flatMap((group) => group.slots.map((slot) => slot.coin.id)));

  if (coins.length === 0 && !missingOnly) return null;

  const visitor = viewerSlots === null;
  const viewerLabels = owner
    ? { owned: t('publicSetDetail.youOwnCoin'), missing: t('publicSetDetail.youMissCoin') }
    : undefined;
  // The coin list can be older than the progress, so a missing coin may have no card here yet.
  const ownerMissesSome = owner !== null && [...owner.statuses.values()].includes('missing');

  return (
    <div data-testid={testId} className="flex flex-col gap-8">
      {missingOnly && groups.length === 0 && (
        <p
          data-testid="public-set-owner-missing-empty"
          role="status"
          className="rounded-[var(--radius-lg)] bg-surface px-5 py-10 text-center text-base font-semibold text-text"
        >
          {t(ownerMissesSome ? 'publicSetDetail.ownerMissingNotListed' : 'publicSetDetail.ownerNothingMissing')}
        </p>
      )}
      {groups.map((group) => (
        <SetYearGroup
          key={group.year}
          year={group.year}
          ownedCount={group.ownedCount}
          totalCount={visitor ? 0 : group.totalCount}
          markAllCount={0}
          summaryTemplate={owner ? t('setProgress.youOwnOfTotal') : undefined}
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
            ownerStatuses={owner?.statuses}
            viewerLabels={viewerLabels}
            collectorTitles
          />
        </SetYearGroup>
      ))}
    </div>
  );
}
