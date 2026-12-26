import type { GapSlot, GapViewResponse, SetMembership } from '@coin-collector/shared';

// The only place that reads the API's `notCounted` marks. The API decides which slots a set with
// "Circulation coins only" on leaves out; the web never works it out from the coin and the switch.

/** False for a collector-only coin in the owner's set while its switch is on. */
export function isCounted(slot: Pick<GapSlot, 'notCounted'>): boolean {
  return slot.notCounted !== true;
}

/** The set holds coins, but none of them counts. */
export function hasNoCountedCoins(view: { totalCount: number; notCountedCount?: number }): boolean {
  return view.totalCount === 0 && (view.notCountedCount ?? 0) > 0;
}

/**
 * The view with owned, total and percent over every slot, for places that mean the whole set.
 * `upgradeCount` and the slots stay as they are. The same object when nothing is left out.
 */
export function withEverySlotCounted(gaps: GapViewResponse): GapViewResponse {
  if (!gaps.notCountedCount) return gaps;
  const totalCount = gaps.slots.length;
  const ownedCount = gaps.slots.filter((slot) => slot.owned).length;
  return {
    ...gaps,
    ownedCount,
    totalCount,
    completionPercent: totalCount === 0 ? 0 : Math.round((ownedCount / totalCount) * 100),
    notCountedCount: 0,
  };
}

/** The set can use the switch: it is on, or some coin is collector only. */
export function canUseCirculationSwitch(gaps: Pick<GapViewResponse, 'circulationOnly' | 'slots'>): boolean {
  return gaps.circulationOnly === true || gaps.slots.some((slot) => slot.coin.collectorOnly === true);
}

/** The membership's coins that count: `coinIds` without `notCountedCoinIds`. */
export function countedCoinIds(set: Pick<SetMembership, 'coinIds' | 'notCountedCoinIds'>): string[] {
  if (!set.notCountedCoinIds || set.notCountedCoinIds.length === 0) return set.coinIds;
  const notCounted = new Set(set.notCountedCoinIds);
  return set.coinIds.filter((id) => !notCounted.has(id));
}
