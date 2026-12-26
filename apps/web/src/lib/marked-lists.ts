// Pure: puts the coins marked on this device on top of a want list, live or saved. Both appliers
// return the same reference when nothing changes and never mutate their input.

import type { WantListResponse } from '@coin-collector/shared';
import { isCounted } from '@/lib/not-counted';
import { completionPercent } from '@/lib/ownership-cache';
import type { OwnedMark } from '@/lib/pending-owned';
import type { SetListData } from '@/lib/saved-lists';

/**
 * The coins to leave out of a list requested at `requestedAt`: every waiting mark, and each sent
 * one until the list was requested after the server confirmed it.
 */
export function hiddenCoinIds(marks: readonly OwnedMark[], requestedAt: number): ReadonlySet<string> {
  return new Set(
    marks
      .filter(({ sentAt }) => sentAt === null || requestedAt <= sentAt)
      .map(({ coinId }) => coinId),
  );
}

export function applyMarksToWantList(
  list: WantListResponse,
  hidden: ReadonlySet<string>,
): WantListResponse {
  const missing = list.missing.filter((want) => !hidden.has(want.coin.id));
  return missing.length === list.missing.length ? list : { ...list, missing };
}

/**
 * Adds to the list's own `ownedCount` instead of recounting: a saved copy leaves owned slots out.
 * The coin has no grade yet, so it isn't listed under upgrades until a newer list says so.
 */
export function applyMarksToSetList(list: SetListData, hidden: ReadonlySet<string>): SetListData {
  const { gaps } = list;
  const slots = gaps.slots.filter(
    (slot) => slot.owned || !isCounted(slot) || !hidden.has(slot.coin.id),
  );
  const marked = gaps.slots.length - slots.length;
  if (marked === 0) return list;
  const ownedCount = gaps.ownedCount + marked;
  return {
    ...list,
    gaps: {
      ...gaps,
      slots,
      ownedCount,
      completionPercent: completionPercent(ownedCount, gaps.totalCount),
    },
  };
}
